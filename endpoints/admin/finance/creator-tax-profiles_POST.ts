import {db} from "../../../helpers/db";
import {sql} from "kysely";
import superjson from "superjson";
import {getAdminServerSessionOrThrow} from "../../../helpers/getAdminSession";
import {hasAdminModule} from "../../../helpers/adminPermissions";
import {creatorTaxProfileSchema} from "../../../helpers/creatorTaxProfileApi";
import {json} from "../../../helpers/commissionInvoiceApi";
export async function handle(request:Request){
 try{
  const admin=await getAdminServerSessionOrThrow(request);
  if(!hasAdminModule(admin.permissions,["finance"]))return json({error:"Forbidden"},403);
  const v=creatorTaxProfileSchema.parse(superjson.parse(await request.text()));
  const productTable=({course:"courses",digital_product:"digital_products",mock_test:"mock_tests",bundle:"course_bundles"} as const)[v.productKind];
  await db.transaction().execute(async trx=>{
   const product=await sql<{teacher_id:number}>`SELECT teacher_id FROM ${sql.table(productTable)} WHERE id=${v.productId}`.execute(trx);
   if(product.rows[0]?.teacher_id!==v.teacherId)throw new Error("Product ownership changed. Refresh the list.");
   const party=await sql<{gstin:string|null}>`SELECT tk_verified_invoice_party(${v.teacherId})->>'gstin' gstin`.execute(trx);
   if(party.rows[0]?.gstin!==v.supplierGstin)throw new Error("Teacher verification or GST registration changed. Refresh the list.");
   await trx.insertInto("creatorProductTaxProfiles").values({teacherId:v.teacherId,productKind:v.productKind,productId:v.productId,supplierGstin:v.supplierGstin,documentType:v.documentType,hsnSac:v.hsnSac,rateBps:v.rateBps,approvedBy:admin.id,approvedAt:new Date()}).onConflict(c=>c.columns(["teacherId","productKind","productId"]).doUpdateSet({supplierGstin:v.supplierGstin,documentType:v.documentType,hsnSac:v.hsnSac,rateBps:v.rateBps,approvedBy:admin.id,approvedAt:new Date()})).execute();
  });
  return json({success:true});
 }catch(error){return json({error:error instanceof Error?error.message:"Unable to save tax classification"},400);}
}