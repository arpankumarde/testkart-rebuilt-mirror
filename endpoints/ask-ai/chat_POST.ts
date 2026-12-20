import { schema } from "./chat_POST.schema";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { reserveAskAiRequest } from "../../helpers/askAiUsage";
import { getAskAiLimits } from "../../helpers/getAskAiLimits";
import { answerAskAi } from "../../helpers/askAiServer";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
export async function handle(request:Request):Promise<Response>{
  // Cross-origin requests are not accepted; session cookie is still required.
  const origin=request.headers.get("Origin");
  if(origin&&origin!==new URL(request.url).origin&&request.headers.get("Sec-Fetch-Site")==="cross-site")return json({error:"Request not allowed."},403);
  let auth:Awaited<ReturnType<typeof getServerUserSession>>;
  try{auth=await getServerUserSession(request);}catch{return json({error:"Please sign in to use Ask AI."},401);}
  if((auth.user.role!=="student"&&auth.user.role!=="teacher")||auth.impersonatorAdminId!=null)return json({error:"Ask AI is available to signed-in students and teachers."},403);
  let input;
  try{const raw=await request.text();if(raw.length>2400)return json({error:"Please keep your question short."},400);input=schema.parse(JSON.parse(raw));}catch{return json({error:"Enter a question between 2 and 500 characters."},400);}
  try{
    const limits=await getAskAiLimits();
    const remaining=await reserveAskAiRequest(auth.user.id,limits.userDailyLimit);
    if(remaining===null)return json({error:limits.userDailyLimit===0?"Ask AI is temporarily paused. You can still search and browse the Help Centre.":"You've reached today's Ask AI limit. Please try again tomorrow (India time). You can still search and browse the Help Centre.",remaining:0},429);
    // Role authorizes access above; it is intentionally not passed to answer selection.
    const result=await answerAskAi(input,{id:auth.user.id},limits.dailyModelLimit);
    return json({...result,remaining});
  }catch(error){console.error("[ask-ai] request failed",error instanceof Error?error.name:"unknown");return json({error:"Ask AI couldn't load the answer. Please try again or visit the Help Centre."},503);}
}