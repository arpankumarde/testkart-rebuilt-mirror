import { sql } from "kysely";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { getAskAiLimits } from "../../../helpers/getAskAiLimits";
export async function handle(request:Request):Promise<Response>{
  try{await getAdminServerSessionOrThrow(request);}catch{return new Response(JSON.stringify({error:"Access denied"}),{status:403,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});}
  try{
    const day=sql`(now() AT TIME ZONE 'Asia/Kolkata')::date`;
    const result=await sql<{requests:string;activeUsers:string;modelAttempts:string;requests7d:string;modelAttempts7d:string}>`
      SELECT coalesce(sum(request_count) FILTER (WHERE usage_day=${day} AND user_id<>0),0) AS "requests",
        count(*) FILTER (WHERE usage_day=${day} AND user_id<>0 AND request_count>0) AS "activeUsers",
        coalesce(sum(ai_attempts) FILTER (WHERE usage_day=${day} AND user_id=0),0) AS "modelAttempts",
        coalesce(sum(request_count) FILTER (WHERE user_id<>0),0) AS "requests7d",
        coalesce(sum(ai_attempts) FILTER (WHERE user_id=0),0) AS "modelAttempts7d"
      FROM ask_ai_daily_usage WHERE usage_day BETWEEN ${day}-6 AND ${day}
    `.execute(db);
    const row=result.rows[0];
    const limits=await getAskAiLimits();
    return new Response(JSON.stringify({requests:Number(row.requests),activeUsers:Number(row.activeUsers),modelAttempts:Number(row.modelAttempts),requests7d:Number(row.requests7d),modelAttempts7d:Number(row.modelAttempts7d),...limits}),{headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
  }catch{return new Response(JSON.stringify({error:"Usage unavailable"}),{status:503,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});}
}