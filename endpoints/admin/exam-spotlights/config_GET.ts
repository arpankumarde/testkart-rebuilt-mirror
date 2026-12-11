import superjson from "superjson";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { hasAdminModule } from "../../../helpers/adminPermissions";
import { fetchAdminExamSpotlights } from "../../../helpers/fetchHomepageExamSpotlightsServer";
export async function handle(request:Request):Promise<Response>{
 try{
  const admin=await getAdminServerSessionOrThrow(request);
  if(!hasAdminModule(admin.permissions,["catalogue"]))return new Response(superjson.stringify({error:"Forbidden"}),{status:403});
  return new Response(superjson.stringify(await fetchAdminExamSpotlights()),{headers:{"Cache-Control":"private, no-store"}});
 }catch(error){console.error("Exam spotlights config",error);return new Response(superjson.stringify({error:"Unable to load exam spotlights"}),{status:400});}
}