import { sql, type Kysely, type Transaction } from "kysely";
import { db } from "./db";
import type { DB } from "./schema";
import { GST_STATE_CODES, isIndianState } from "./indianLocationsData";
import { getInvoiceSupplier } from "./invoicePdfShared";
import { splitInclusiveCommission, indianFinancialYear, commissionInvoiceNumber } from "./commissionInvoiceMath";
import type { CommissionRow, CommissionInvoiceSnapshot } from "./commissionInvoiceTypes";
import type { BillingDetails } from "../endpoints/account/billing-details_GET.schema";
type Db = Kysely<DB> | Transaction<DB>;
type Raw = {order_id:number;teacher_id:number;teacher_name:string;sold_at:Date;gross_paise:string;commission_paise:string;billing_details:BillingDetails|null;payment_reference:string|null};
export function billingParty(billing: BillingDetails|null) {
  const state=billing?.state;
  if (!billing?.name?.trim() || !billing.address?.trim() || !isIndianState(state)) return null;
  const stateCode=String(GST_STATE_CODES[state]).padStart(2,"0");
  const gstin=billing.gstin?.trim().toUpperCase() || null;
  if (gstin && (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[A-Z0-9]$/.test(gstin)||!gstin.startsWith(stateCode))) return null;
  return {name:billing.name.trim(),address:billing.address.trim(),state,stateCode,gstin};
}
// Only regular educational content sales, with a recorded sale-time fee and exact paid-order reconciliation.
// Special payment/discount types, sponsored orders, live assessments and unmatched lines are not invoiced here.
function candidates(teacherId?:number,orderId?:number) {
  return sql`WITH eligible AS (
    SELECT o.* FROM orders o
    WHERE o.status='completed' AND o.refunded_at IS NULL AND o.total_amount>0
      AND o.gateway_env IS DISTINCT FROM 'sandbox' AND COALESCE(o.tcoins_redeemed,0)=0
      AND COALESCE(o.live_balance_used,0)=0 AND o.payment_method IS DISTINCT FROM 'teacher_sponsored'
      AND NOT EXISTS(SELECT 1 FROM teacher_sponsored_enrollments x WHERE x.order_id=o.id)
      AND NOT EXISTS(SELECT 1 FROM live_test_enrollments x WHERE x.payment_order_id=o.id)
      AND NOT EXISTS(SELECT 1 FROM spin_coupons x WHERE x.promo_code_id=o.promo_code_id)
      ${orderId===undefined?sql``:sql`AND o.id=${orderId}`}
    ), items AS (
      SELECT e.id order_id, COALESCE(c.teacher_id,d.teacher_id,m.teacher_id) teacher_id,
        oi.price_at_purchase-COALESCE(oi.discount_amount,0) gross,
        oi.platform_fee_percentage fee
      FROM eligible e JOIN order_items oi ON oi.order_id=e.id
      LEFT JOIN courses c ON c.id=oi.course_id
      LEFT JOIN digital_products d ON d.id=oi.digital_product_id
      LEFT JOIN mock_tests m ON m.id=oi.mock_test_id
      WHERE e.bundle_id IS NULL
      AND (CASE WHEN c.id IS NOT NULL THEN 1 ELSE 0 END+CASE WHEN d.id IS NOT NULL THEN 1 ELSE 0 END+CASE WHEN m.id IS NOT NULL THEN 1 ELSE 0 END)=1
      AND oi.mentorship_teacher_id IS NULL AND oi.mentorship_booking_id IS NULL AND oi.group_lesson_id IS NULL AND oi.live_course_id IS NULL
      UNION ALL SELECT e.id, cb.teacher_id,e.total_amount,e.platform_fee_percentage FROM eligible e JOIN course_bundles cb ON cb.id=e.bundle_id
    ), valid_orders AS (
      SELECT i.order_id FROM items i JOIN eligible e ON e.id=i.order_id GROUP BY i.order_id,e.total_amount,e.bundle_id
      HAVING bool_and(i.teacher_id IS NOT NULL AND i.fee IS NOT NULL AND i.fee BETWEEN 0 AND 100 AND i.gross>=0)
      AND SUM(i.gross)=e.total_amount
      AND (e.bundle_id IS NOT NULL OR COUNT(*)=(SELECT COUNT(*) FROM order_items oi WHERE oi.order_id=i.order_id))
    ), grouped AS (
      SELECT i.order_id,i.teacher_id,ROUND(SUM(i.gross)*100)::bigint gross_paise,ROUND(SUM(i.gross*i.fee/100)*100)::bigint commission_paise
      FROM items i JOIN valid_orders v ON v.order_id=i.order_id
      GROUP BY i.order_id,i.teacher_id HAVING SUM(i.gross*i.fee/100)>0
    )
    SELECT g.*, t.display_name teacher_name,CASE WHEN b.verification_status='verified' AND b.invoice_identity_verified_at IS NOT NULL THEN jsonb_build_object('name',b.invoice_legal_name,'address',b.invoice_address,'state',b.invoice_state,'gstin',b.invoice_gstin) ELSE NULL END billing_details,COALESCE(e.paid_at,e.created_at) sold_at,e.payment_transaction_id payment_reference
    FROM grouped g JOIN eligible e ON e.id=g.order_id JOIN teachers t ON t.id=g.teacher_id LEFT JOIN teacher_bank_details b ON b.teacher_id=t.id
    WHERE g.commission_paise>0 ${teacherId===undefined?sql``:sql`AND g.teacher_id=${teacherId}`}`;
}
function pendingRow(r:Raw):CommissionRow {
  const b=billingParty(r.billing_details);
  return {orderId:r.order_id,teacherId:r.teacher_id,teacherName:r.teacher_name,soldAt:new Date(r.sold_at).toISOString(),grossPaise:Number(r.gross_paise),commissionPaise:Number(r.commission_paise),billingReady:!!b,billingName:b?.name??null,billingAddress:b?.address??null,billingState:b?.state??null,billingGstin:b?.gstin??null,invoiceId:null,invoiceNumber:null,issuedAt:null,taxablePaise:null,cgstPaise:null,sgstPaise:null,igstPaise:null,refundReview:false};
}
export async function listPendingCommission(offset:number,limit:number,teacherId?:number){
  const r=await sql<Raw>`SELECT q.* FROM (${candidates(teacherId)}) q WHERE NOT EXISTS(SELECT 1 FROM platform_commission_invoices i WHERE i.order_id=q.order_id AND i.teacher_id=q.teacher_id) ORDER BY q.sold_at DESC,q.order_id DESC,q.teacher_id LIMIT ${limit+1} OFFSET ${offset}`.execute(db);
  return {rows:r.rows.slice(0,limit).map(pendingRow),hasMore:r.rows.length>limit};
}
// Payment triggers are the primary issuance mechanism. This bounded pass
// recovers eligible missing invoices after transient errors or later identity approval.
export async function recoverAutomaticCommissionInvoices(teacherId?:number,limit=100){
  const pending=await sql<{order_id:number}>`SELECT DISTINCT q.order_id FROM (${candidates(teacherId)}) q
    WHERE q.sold_at>=now()-interval '30 days' AND tk_verified_invoice_party(q.teacher_id) IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM platform_commission_invoices i WHERE i.order_id=q.order_id AND i.teacher_id=q.teacher_id)
    ORDER BY q.order_id LIMIT ${limit}`.execute(db);
  let issued=0;
  for(const row of pending.rows){
    try{const result=await sql<{issued:number}>`SELECT tk_issue_automatic_commission(${row.order_id}) issued`.execute(db);issued+=Number(result.rows[0]?.issued||0);}
    catch(e){console.error("Commission invoice recovery failed for order",row.order_id,e);}
  }
  return issued;
}
export async function listIssuedCommission(offset:number,limit:number,teacherId?:number){
  const r=await db.selectFrom("platformCommissionInvoices as i").leftJoin("orders as o","o.id","i.orderId").selectAll("i").select(["o.status as orderStatus","o.refundedAt"]).$if(teacherId!==undefined,q=>q.where("i.teacherId","=",teacherId!)).orderBy("i.issuedAt","desc").orderBy("i.id","desc").limit(limit+1).offset(offset).execute();
  const rows:CommissionRow[]=r.slice(0,limit).map(x=>{
    const s=x.snapshot as unknown as CommissionInvoiceSnapshot;
    return {orderId:x.orderId,teacherId:x.teacherId,teacherName:s.recipient.name,soldAt:s.soldAt,grossPaise:Number(x.grossPaise),commissionPaise:Number(x.commissionPaise),billingReady:true,billingName:s.recipient.name,billingAddress:s.recipient.address,billingState:s.recipient.state,billingGstin:s.recipient.gstin,invoiceId:x.id,invoiceNumber:x.invoiceNumber,issuedAt:new Date(x.issuedAt).toISOString(),taxablePaise:Number(x.taxablePaise),cgstPaise:Number(x.cgstPaise),sgstPaise:Number(x.sgstPaise),igstPaise:Number(x.igstPaise),refundReview:x.orderStatus==="refunded"||!!x.refundedAt||x.orderStatus===null};
  });
  return {rows,hasMore:r.length>limit};
}
export async function issueCommissionInvoice(orderId:number,teacherId:number,sac:string,adminId:number,expectedCommissionPaise:number,expectedBilling:string){
  return db.transaction().execute(async trx=>{
    await sql`SELECT pg_advisory_xact_lock(hashtext(${"commission-invoice:"+orderId+":"+teacherId}))`.execute(trx);
    await trx.selectFrom("orders").select("id").where("id","=",orderId).forUpdate().executeTakeFirstOrThrow();
    const existing=await trx.selectFrom("platformCommissionInvoices").select(["id","invoiceNumber"]).where("orderId","=",orderId).where("teacherId","=",teacherId).executeTakeFirst();
    if(existing)return existing;
    const raw=(await sql<Raw>`SELECT * FROM (${candidates(teacherId,orderId)}) q`.execute(trx)).rows[0];
    if(!raw)throw new Error("This order is not eligible for a new commission invoice.");
    const row=pendingRow(raw);
    if(row.commissionPaise!==expectedCommissionPaise)throw new Error("Commission changed. Refresh and review it again.");
    const recipient=billingParty(raw.billing_details);
    if(!recipient)throw new Error("Teacher legal identity must be approved in bank verification before issuing.");
    if(JSON.stringify([recipient.name,recipient.address,recipient.state,recipient.gstin])!==expectedBilling)throw new Error("Billing details changed. Refresh and review again.");
    const now=new Date();
    if(now.getTime()-new Date(raw.sold_at).getTime()>30*86400000)throw new Error("This sale is outside the review window. Ask finance to handle the historical invoice separately.");
    const supplier=getInvoiceSupplier(now);
    const split=splitInclusiveCommission(row.commissionPaise,supplier.companyGstin.slice(0,2)===recipient.stateCode);
    const fy=indianFinancialYear(now);
    const seq=await trx.insertInto("platformCommissionInvoiceSequences").values({financialYear:fy,lastNumber:1}).onConflict(c=>c.column("financialYear").doUpdateSet(e=>({lastNumber:e("platformCommissionInvoiceSequences.lastNumber","+",1)}))).returning("lastNumber").executeTakeFirstOrThrow();
    const invoiceNumber=commissionInvoiceNumber(fy,seq.lastNumber);
    const snapshot:CommissionInvoiceSnapshot={supplier,recipient,sac,orderId,teacherId,paymentReference:raw.payment_reference,soldAt:row.soldAt,issuedAt:now.toISOString(),grossPaise:row.grossPaise,commissionPaise:row.commissionPaise,...split,invoiceNumber};
    return trx.insertInto("platformCommissionInvoices").values({orderId,teacherId,invoiceNumber,issuedAt:now,grossPaise:String(row.grossPaise),commissionPaise:String(row.commissionPaise),taxablePaise:String(split.taxablePaise),cgstPaise:String(split.cgstPaise),sgstPaise:String(split.sgstPaise),igstPaise:String(split.igstPaise),snapshot:JSON.stringify(snapshot),issuedBy:adminId}).returning(["id","invoiceNumber"]).executeTakeFirstOrThrow();
  });
}