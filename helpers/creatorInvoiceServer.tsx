import {sql} from "kysely";
import {db} from "./db";
export async function issueCreatorInvoicesForOrder(orderId:number){
  const r=await sql<{issued:number}>`SELECT tk_issue_creator_invoices(${orderId}) issued`.execute(db);
  return Number(r.rows[0]?.issued||0);
}
// Retry only recent paid, verified seller orders that have no original invoice.
export async function recoverCreatorInvoices(teacherId?:number,limit=100){
  const rows=await sql<{id:number}>`SELECT o.id FROM orders o WHERE o.status='completed' AND o.total_amount>0 AND o.invoice_number IS NULL AND o.refunded_at IS NULL AND coalesce(o.paid_at,o.created_at)>=now()-interval '30 days'
    AND EXISTS(SELECT 1 FROM tk_creator_order_items(o.id) i WHERE (${teacherId??null}::integer IS NULL OR i.teacher_id=${teacherId??null}::integer)
      AND tk_verified_invoice_party(i.teacher_id) IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM creator_sales_invoices x WHERE x.order_id=o.id AND x.teacher_id=i.teacher_id)
      AND (tk_verified_invoice_party(i.teacher_id)->>'gstin' IS NULL OR NOT EXISTS(
        SELECT 1 FROM tk_creator_order_items(o.id) l WHERE l.teacher_id=i.teacher_id AND NOT EXISTS(SELECT 1 FROM creator_product_tax_profiles p WHERE p.teacher_id=l.teacher_id AND p.product_kind=l.product_kind AND p.product_id=l.product_id AND p.supplier_gstin=tk_verified_invoice_party(i.teacher_id)->>'gstin'))))
    ORDER BY o.id DESC LIMIT ${limit}`.execute(db);
  let issued=0;
  for(const row of rows.rows){try{issued+=await issueCreatorInvoicesForOrder(row.id);}catch(error){console.error("Creator invoice recovery failed",row.id,error);}}
  return issued;
}