import { sql } from "kysely";
import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import superjson from "superjson";
import type { OutputType,RewardRow } from "./rewards_GET.schema";
export async function handle(request:Request):Promise<Response>{
 try{
  const {user,teacherRole,effectiveTeacherId}=await getServerUserSession(request);
  if(user.role!=="student" && (user.role!=="teacher" || teacherRole!=="owner" || effectiveTeacherId!==user.id))return new Response(superjson.stringify({error:"Student or teacher owner account required"}),{status:403});
  const [totals,history]=await Promise.all([
    sql<{credited:string;pending:string;reversed:string}>`SELECT coalesce(sum(amount) FILTER (WHERE status='credited'),0) credited,coalesce(sum(amount) FILTER (WHERE status='pending'),0) pending,coalesce(sum(amount) FILTER (WHERE status='reversed'),0) reversed FROM affiliate_reward_ledger WHERE student_id=${user.id} AND owner_role=${user.role}`.execute(db),
    sql<{orderId:number;title:string;paidAt:Date|string;amount:string;status:RewardRow["status"]}>`SELECT order_id,title,paid_at,amount,status FROM affiliate_reward_ledger WHERE student_id=${user.id} AND owner_role=${user.role} ORDER BY paid_at DESC,order_id DESC LIMIT 100`.execute(db)
  ]);
  const row=totals.rows[0];
  const output:OutputType={credited:Number(row?.credited??0),pending:Number(row?.pending??0),reversed:Number(row?.reversed??0),history:history.rows.map(r=>({...r,paidAt:new Date(r.paidAt).toISOString(),amount:Number(r.amount)}))};
  return new Response(superjson.stringify(output),{headers:{"Cache-Control":"private, no-store"}});
 }catch(e){console.error("Affiliate rewards unavailable",e);return new Response(superjson.stringify({error:"Could not load affiliate rewards"}),{status:400});}
}