import superjson from "superjson";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { hasAdminModule } from "../../../helpers/adminPermissions";
import { issueSchema,json } from "../../../helpers/commissionInvoiceApi";
import { issueCommissionInvoice } from "../../../helpers/commissionInvoiceServer";
export async function handle(request:Request){
  try{
    const admin=await getAdminServerSessionOrThrow(request);
    if(!hasAdminModule(admin.permissions,["finance"]))return json({error:"Forbidden"},403);
    const p=issueSchema.parse(superjson.parse(await request.text()));
    const result=await issueCommissionInvoice(p.orderId,p.teacherId,p.sac,admin.id,p.expectedCommissionPaise,p.expectedBilling);
    return json(result);
  }catch(e){console.error("Commission issue error",e);return json({error:e instanceof Error && !/database|select|insert|constraint/i.test(e.message)?e.message:"Unable to issue invoice. Review and try again."},400);}
}
