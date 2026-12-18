import {updateRecent} from "../../../helpers/payuLedger";
import {getAdminServerSessionOrThrow} from "../../../helpers/getAdminSession";
import {hasAdminModule} from "../../../helpers/adminPermissions";
export async function handle(request:Request){
  if(request.headers.get("x-payu-sync")!=="1")return new Response(null,{status:400});
  try{
    const {permissions}=await getAdminServerSessionOrThrow(request);
    if(!hasAdminModule(permissions,["payu_settlements"])&&!hasAdminModule(permissions,["finance"]))return new Response(null,{status:403});
  }catch{return new Response(null,{status:401})}
  try{return Response.json({updated:await updateRecent()})}
  catch{return Response.json({error:"PayU update delayed."},{status:502})}
}