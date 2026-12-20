import { sql } from "kysely";
import { db } from "./db";
const day=sql`(now() AT TIME ZONE 'Asia/Kolkata')::date`;
// Atomic limits; user_id 0 is reserved for the global AI model-attempt counter.
export async function reserveAskAiRequest(userId:number, userDailyLimit:number):Promise<number|null> {
  if(userDailyLimit===0)return null;
  const row=await sql<{requestCount:number}>`INSERT INTO ask_ai_daily_usage (usage_day,user_id,request_count)
    VALUES (${day},${userId},1) ON CONFLICT (usage_day,user_id) DO UPDATE
    SET request_count=ask_ai_daily_usage.request_count+1
    WHERE ask_ai_daily_usage.request_count < ${userDailyLimit} RETURNING request_count AS "requestCount"`.execute(db);
  const count=row.rows[0]?.requestCount;return count==null?null:Math.max(0,userDailyLimit-count);
}
export async function reserveAskAiModel(userId:number, dailyModelLimit:number):Promise<boolean> {
  if(dailyModelLimit===0)return false;
  return db.transaction().execute(async trx=>{
    const global=await sql`INSERT INTO ask_ai_daily_usage (usage_day,user_id,ai_attempts)
      VALUES (${day},0,1) ON CONFLICT (usage_day,user_id) DO UPDATE
      SET ai_attempts=ask_ai_daily_usage.ai_attempts+1 WHERE ask_ai_daily_usage.ai_attempts < ${dailyModelLimit}
      RETURNING user_id`.execute(trx);
    if(!global.rows.length)return false;
    await sql`UPDATE ask_ai_daily_usage SET ai_attempts=ai_attempts+1 WHERE usage_day=${day} AND user_id=${userId}`.execute(trx);
    return true;
  });
}
export async function getAskAiRemaining(userId:number, userDailyLimit:number):Promise<number> {
  const result=await sql<{requestCount:number}>`SELECT request_count AS "requestCount" FROM ask_ai_daily_usage WHERE usage_day=${day} AND user_id=${userId}`.execute(db);
  return Math.max(0,userDailyLimit-(result.rows[0]?.requestCount??0));
}