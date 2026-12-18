import {db} from "../../../helpers/db";
import {sql} from "kysely";
import {getAdminServerSessionOrThrow} from "../../../helpers/getAdminSession";
import {hasAdminModule} from "../../../helpers/adminPermissions";
import {json} from "../../../helpers/commissionInvoiceApi";
import type {CreatorTaxProduct} from "../../../helpers/creatorTaxProfileApi";
export async function handle(request:Request){
 try{
  const admin=await getAdminServerSessionOrThrow(request);
  if(!hasAdminModule(admin.permissions,["finance"]))return json({error:"Forbidden"},403);
  const search=(new URL(request.url).searchParams.get("search")||"").trim().slice(0,150);
  const pattern="%"+search+"%";
  const rows=await sql<CreatorTaxProduct>`WITH products AS (
   SELECT teacher_id,'course' product_kind,id product_id,title FROM courses
   UNION ALL SELECT teacher_id,'digital_product',id,title FROM digital_products
   UNION ALL SELECT teacher_id,'mock_test',id,title FROM mock_tests
   UNION ALL SELECT teacher_id,'bundle',id,title FROM course_bundles
  ), parties AS(SELECT b.teacher_id,tk_verified_invoice_party(b.teacher_id)->>'gstin' gstin FROM (SELECT teacher_id FROM teacher_bank_details WHERE verification_status='verified' AND invoice_identity_verified_at IS NOT NULL UNION SELECT teacher_id FROM teacher_invoice_profiles WHERE gst_registered) b)
  SELECT x.*,t.display_name teacher_name,b.gstin,p.document_type,p.hsn_sac,p.rate_bps FROM products x JOIN parties b ON b.teacher_id=x.teacher_id AND b.gstin IS NOT NULL JOIN teachers t ON t.id=x.teacher_id
  LEFT JOIN creator_product_tax_profiles p ON p.teacher_id=x.teacher_id AND p.product_kind=x.product_kind AND p.product_id=x.product_id AND p.supplier_gstin=b.gstin
  WHERE (x.title ILIKE ${pattern} OR t.display_name ILIKE ${pattern} OR x.product_id::text=${search}) ORDER BY (p.document_type IS NOT NULL), x.title LIMIT 40`.execute(db);
  return json({rows:rows.rows});
 }catch(error){console.error("Creator tax profile list",error);return json({error:"Unable to load product tax classifications"},400);}
}