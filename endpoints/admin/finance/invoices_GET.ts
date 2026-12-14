import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { hasAdminModule } from "../../../helpers/adminPermissions";
import { listPendingCommission,listIssuedCommission } from "../../../helpers/commissionInvoiceServer";
import { params,json,pdfResponse } from "../../../helpers/commissionInvoiceApi";
import { commissionInvoicePdf } from "../../../helpers/commissionInvoicePdf";
import type { CommissionInvoiceSnapshot } from "../../../helpers/commissionInvoiceTypes";
import { db } from "../../../helpers/db";
export async function handle(request:Request){
  try{
    const admin=await getAdminServerSessionOrThrow(request);
    if(!hasAdminModule(admin.permissions,["finance"]))return json({error:"Forbidden"},403);
    const p=params(request);
    if(p.view==="pdf"){
      if(!p.id)return json({error:"Invoice ID is required"},400);
      const row=await db.selectFrom("platformCommissionInvoices").select(["snapshot","invoiceNumber"]).where("id","=",p.id).executeTakeFirst();
      if(!row)return json({error:"Invoice not found"},404);
      return pdfResponse(await commissionInvoicePdf(row.snapshot as unknown as CommissionInvoiceSnapshot),row.invoiceNumber);
    }
    if(p.view==="issued")return json(await listIssuedCommission((p.page-1)*50,50));
    if(p.view==="pending")return json(await listPendingCommission((p.page-1)*50,50));
    return json({error:"Invalid invoice view"},400);
  }catch(e){console.error("Admin commission invoice error",e);return json({error:"Unable to load invoices. Check access and try again."},e instanceof Error && /auth|access|forbidden/i.test(e.message)?403:400);}
}
