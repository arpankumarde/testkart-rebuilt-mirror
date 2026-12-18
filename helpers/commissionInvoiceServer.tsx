import { sql, type Kysely, type Transaction } from "kysely";
import { db } from "./db";
import type { DB } from "./schema";
import { GST_STATE_CODES, isIndianState } from "./indianLocationsData";
import { getInvoiceSupplier } from "./invoicePdfShared";
import { splitInclusiveCommission, indianFinancialYear, commissionInvoiceNumber } from "./commissionInvoiceMath";
import type { CommissionRow, CommissionInvoiceSnapshot } from "./commissionInvoiceTypes";
import type { BillingDetails } from "../endpoints/account/billing-details_GET.schema";
type Db = Kysely<DB> | Transaction<DB>;
type Raw = {orderId:number;teacherId:number;teacherName:string;soldAt:Date;grossPaise:string;commissionPaise:string;billingDetails:BillingDetails|null;paymentReference:string|null};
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
    SELECT g.*, t.display_name teacher_name,tk_verified_invoice_party(t.id) billing_details,COALESCE(e.paid_at,e.created_at) sold_at,e.payment_transaction_id payment_reference
    FROM grouped g JOIN eligible e ON e.id=g.order_id JOIN teachers t ON t.id=g.teacher_id
    WHERE g.commission_paise>0 ${teacherId===undefined?sql``:sql`AND g.teacher_id=${teacherId}`}`;
}
function pendingRow(r:Raw):CommissionRow {
  const b=billingParty(r.billingDetails);
  return {orderId:r.orderId,teacherId:r.teacherId,teacherName:r.teacherName,soldAt:new Date(r.soldAt).toISOString(),grossPaise:Number(r.grossPaise),commissionPaise:Number(r.commissionPaise),billingReady:!!b,billingName:b?.name??null,billingAddress:b?.address??null,billingState:b?.state??null,billingGstin:b?.gstin??null,invoiceId:null,invoiceNumber:null,issuedAt:null,taxablePaise:null,cgstPaise:null,sgstPaise:null,igstPaise:null,refundReview:false};
}
export async function listPendingCommission(offset:number,limit:number,teacherId?:number){
  const r=await sql<Raw>`SELECT q.* FROM (${candidates(teacherId)}) q WHERE NOT EXISTS(SELECT 1 FROM platform_commission_invoices i WHERE i.order_id=q.order_id AND i.teacher_id=q.teacher_id) ORDER BY q.sold_at DESC,q.order_id DESC,q.teacher_id LIMIT ${limit+1} OFFSET ${offset}`.execute(db);
  return {rows:r.rows.slice(0,limit).map(pendingRow),hasMore:r.rows.length>limit};
}

// Count documents by teacher and sale, but batch by distinct transaction ID.
// Only IDs and aggregate counts leave this helper. Issuance rechecks eligibility.
export async function invoiceQueue(cursor?:{ordersBefore:number|null;subscriptionsBefore:number|null}){
  const result=await sql<{kind:string;total:number;historical:number;blocked:number;remaining:number;ids:number[]}>`
    WITH commissions AS (
      SELECT q.order_id, q.teacher_id, q.sold_at FROM (${candidates()}) q
      WHERE NOT EXISTS (SELECT 1 FROM platform_commission_invoices p WHERE p.order_id=q.order_id AND p.teacher_id=q.teacher_id)
    ), customer AS MATERIALIZED (
      SELECT o.id order_id,i.teacher_id,coalesce(o.paid_at,o.created_at) sold_at,o.user_id,sum(i.gross_paise) gross
      FROM orders o CROSS JOIN LATERAL tk_creator_order_items(o.id) i
      WHERE o.invoice_number IS NULL AND o.status='completed' AND o.refunded_at IS NULL AND o.total_amount>0
        AND o.gateway_env IS DISTINCT FROM 'sandbox'
        AND NOT EXISTS (SELECT 1 FROM creator_sales_invoices c WHERE c.order_id=o.id AND c.teacher_id=i.teacher_id)
      GROUP BY o.id,i.teacher_id HAVING sum(i.gross_paise)>0
    ), missing AS MATERIALIZED (
      SELECT 'commission' kind,order_id id,teacher_id,sold_at FROM commissions
      UNION ALL SELECT 'customer',order_id,teacher_id,sold_at FROM customer
      UNION ALL SELECT 'subscription',id,teacher_id,created_at FROM subscription_transactions
        WHERE status='completed' AND amount>0 AND refunded_at IS NULL AND invoice_number IS NULL
    ), parties AS MATERIALIZED (
      SELECT teacher_id,tk_verified_invoice_party(teacher_id) party FROM
        (SELECT DISTINCT teacher_id FROM missing WHERE sold_at BETWEEN now()-interval '30 days' AND now()) t
    ), checks AS (
      SELECT m.*,coalesce(m.sold_at<now()-interval '30 days',false) old,
        coalesce(m.sold_at BETWEEN now()-interval '30 days' AND now() AND p.party IS NOT NULL AND
          CASE m.kind
            WHEN 'commission' THEN EXISTS(SELECT 1 FROM platform_invoice_automation_settings WHERE id=1 AND enabled)
            WHEN 'customer' THEN coalesce(nullif(trim(s.billing_details->>'name'),''),nullif(trim(s.display_name),'')) IS NOT NULL AND
              (p.party->>'gstin' IS NULL OR (
                tk_invoice_state_code(s.billing_details->>'state') IS NOT NULL
                AND (b.gstin IS NULL OR (b.gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[A-Z0-9]$' AND left(b.gstin,2)=tk_invoice_state_code(s.billing_details->>'state')))
                AND ((c.gross<5000000 AND b.gstin IS NULL) OR length(trim(s.billing_details->>'address'))>=5)
                AND (SELECT count(*)=count(t.document_type) AND count(DISTINCT t.document_type)=1
                  FROM tk_creator_order_items(m.id) i LEFT JOIN creator_product_tax_profiles t
                    ON t.teacher_id=i.teacher_id AND t.product_kind=i.product_kind AND t.product_id=i.product_id AND t.supplier_gstin=p.party->>'gstin'
                  WHERE i.teacher_id=m.teacher_id)
              ))
            ELSE true END,false) ready
      FROM missing m LEFT JOIN parties p USING(teacher_id)
      LEFT JOIN customer c ON m.kind='customer' AND c.order_id=m.id AND c.teacher_id=m.teacher_id
      LEFT JOIN students s ON s.id=c.user_id
      CROSS JOIN LATERAL (SELECT nullif(upper(trim(s.billing_details->>'gstin')),'') gstin) b
    ), queue AS (
      SELECT *,CASE WHEN kind='subscription' THEN 'subscriptions' ELSE 'orders' END bucket,
        ready AND id::bigint < CASE WHEN kind='subscription' THEN ${cursor?cursor.subscriptionsBefore??0:2147483648}::bigint
          ELSE ${cursor?cursor.ordersBefore??0:2147483648}::bigint END pending
      FROM checks
    )
    SELECT coalesce(kind,bucket) kind,count(*)::int total,count(*) FILTER(WHERE old)::int historical,
      count(*) FILTER(WHERE NOT old AND NOT ready)::int blocked,
      count(DISTINCT id) FILTER(WHERE pending)::int remaining,
      (array_agg(DISTINCT id ORDER BY id DESC) FILTER(WHERE pending))[1:16] ids
    FROM queue GROUP BY GROUPING SETS ((kind),(bucket))
  `.execute(db);
  const find=(key:string)=>result.rows.find(r=>r.kind===key);
  const orders=find("orders"),subscriptions=find("subscriptions");
  return {
    orders:orders?.ids??[],subscriptions:subscriptions?.ids??[],
    summary:{
      commission:find("commission")?.total??0,customer:find("customer")?.total??0,subscription:find("subscription")?.total??0,
      historical:(orders?.historical??0)+(subscriptions?.historical??0),
      blocked:(orders?.blocked??0)+(subscriptions?.blocked??0),
      orders:orders?.remaining??0,subscriptions:subscriptions?.remaining??0
    }
  };
}
// Payment triggers are the primary issuance mechanism. This bounded pass
// recovers eligible missing invoices after transient errors or later identity approval.
export async function recoverAutomaticCommissionInvoices(teacherId?:number,limit=100){
  const pending=await sql<{orderId:number}>`SELECT DISTINCT q.order_id FROM (${candidates(teacherId)}) q
    WHERE q.sold_at>=now()-interval '30 days' AND tk_verified_invoice_party(q.teacher_id) IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM platform_commission_invoices i WHERE i.order_id=q.order_id AND i.teacher_id=q.teacher_id)
    ORDER BY q.order_id LIMIT ${limit}`.execute(db);
  let issued=0;
  for(const row of pending.rows){
    try{const result=await sql<{issued:number}>`SELECT tk_issue_automatic_commission(${row.orderId}) issued`.execute(db);issued+=Number(result.rows[0]?.issued||0);}
    catch(e){console.error("Commission invoice recovery failed for order",row.orderId,e);}
  }
  return issued;
}
export async function listIssuedCommission(offset:number,limit:number,teacherId?:number){
  const r=await db.selectFrom("platformCommissionInvoices as i").leftJoin("orders as o","o.id","i.orderId").selectAll("i").select(["o.status as orderStatus","o.refundedAt"]).$if(teacherId!==undefined,q=>q.where("i.teacherId","=",teacherId!)).orderBy("o.paidAt","desc").orderBy("i.id","desc").limit(limit+1).offset(offset).execute();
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
    const recipient=billingParty(raw.billingDetails);
    if(!recipient)throw new Error("Complete the teacher’s invoice billing details before issuing.");
    if(JSON.stringify([recipient.name,recipient.address,recipient.state,recipient.gstin])!==expectedBilling)throw new Error("Billing details changed. Refresh and review again.");
    const now=new Date();
    if(now.getTime()-new Date(raw.soldAt).getTime()>30*86400000)throw new Error("This sale is outside the review window. Ask finance to handle the historical invoice separately.");
    const supplier=getInvoiceSupplier(now);
    const split=splitInclusiveCommission(row.commissionPaise,supplier.companyGstin.slice(0,2)===recipient.stateCode);
    const fy=indianFinancialYear(now);
    const seq=await trx.insertInto("platformCommissionInvoiceSequences").values({financialYear:fy,lastNumber:1}).onConflict(c=>c.column("financialYear").doUpdateSet(e=>({lastNumber:e("platformCommissionInvoiceSequences.lastNumber","+",1)}))).returning("lastNumber").executeTakeFirstOrThrow();
    const invoiceNumber=commissionInvoiceNumber(fy,seq.lastNumber);
    const snapshot:CommissionInvoiceSnapshot={supplier,recipient,sac,orderId,teacherId,paymentReference:raw.paymentReference,soldAt:row.soldAt,issuedAt:now.toISOString(),grossPaise:row.grossPaise,commissionPaise:row.commissionPaise,...split,invoiceNumber};
    return trx.insertInto("platformCommissionInvoices").values({orderId,teacherId,invoiceNumber,issuedAt:now,grossPaise:String(row.grossPaise),commissionPaise:String(row.commissionPaise),taxablePaise:String(split.taxablePaise),cgstPaise:String(split.cgstPaise),sgstPaise:String(split.sgstPaise),igstPaise:String(split.igstPaise),snapshot:JSON.stringify(snapshot),issuedBy:adminId}).returning(["id","invoiceNumber"]).executeTakeFirstOrThrow();
  });
}