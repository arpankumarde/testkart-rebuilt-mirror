import { getServerUserSession } from "../../helpers/getServerUserSession";
import { getAskAiLimits } from "../../helpers/getAskAiLimits";
import { getAskAiRemaining } from "../../helpers/askAiUsage";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
export async function handle(request:Request):Promise<Response>{
  let auth:Awaited<ReturnType<typeof getServerUserSession>>;
  try{auth=await getServerUserSession(request);}catch{return json({error:"Please sign in to use Ask AI."},401);}
  if((auth.user.role!=="student"&&auth.user.role!=="teacher")||auth.impersonatorAdminId!=null)return json({error:"Access denied"},403);
  try{
    const limits=await getAskAiLimits();
    const remaining=await getAskAiRemaining(auth.user.id,limits.userDailyLimit);
    return json({remaining,userDailyLimit:limits.userDailyLimit});
  }catch{return json({error:"Couldn't check Ask AI limit."},503);}
}