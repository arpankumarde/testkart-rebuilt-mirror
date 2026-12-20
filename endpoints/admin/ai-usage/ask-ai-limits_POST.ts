import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { db } from "../../../helpers/db";
import { ASK_AI_LIMITS_KEY } from "../../../helpers/askAiLimits";
import { schema } from "./ask-ai-limits_POST.schema";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
export async function handle(request:Request):Promise<Response>{
  if(request.headers.get("Sec-Fetch-Site")==="cross-site")return json({error:"Request not allowed."},403);
  let admin:Awaited<ReturnType<typeof getAdminServerSessionOrThrow>>;
  try{admin=await getAdminServerSessionOrThrow(request);}catch{return json({error:"Access denied"},403);}
  let limits;
  try{const raw=await request.text();if(raw.length>1000)return json({error:"Invalid input."},400);limits=schema.parse(JSON.parse(raw));}
  catch{return json({error:"Enter valid non-negative whole-number limits."},400);}
  try{
    const change={settingValue:JSON.stringify(limits),updatedAt:new Date(),updatedByAdminId:admin.id};
    await db.insertInto("platformSettings").values({settingKey:ASK_AI_LIMITS_KEY,...change})
      .onConflict(oc=>oc.column("settingKey").doUpdateSet(change)).execute();
    return json(limits);
  }catch(error){console.error("[ask-ai-limits] Save failed",error instanceof Error?error.name:"unknown");return json({error:"Couldn't save Ask AI limits."},503);}
}