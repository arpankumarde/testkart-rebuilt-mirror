import { sql } from "kysely";
import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { affiliateCatalogue } from "../../../helpers/affiliateCatalogue";
import superjson from "superjson";
import { schema } from "./dashboard_GET.schema";
export async function handle(request:Request):Promise<Response>{
 try{
  const {user,teacherRole,effectiveTeacherId}=await getServerUserSession(request);
  if(user.role!=="student" && (user.role!=="teacher" || teacherRole!=="owner" || effectiveTeacherId!==user.id)) return new Response(superjson.stringify({error:"Student or teacher owner account required"}),{status:403});
  const {q,kind,page}=schema.parse(Object.fromEntries(new URL(request.url).searchParams.entries()));
  const [catalogue,stats]=await Promise.all([
   affiliateCatalogue.search(q,kind,page,user.role==="teacher"?user.id:undefined),
   sql<{code:string;title:string;kind:string;clicks:string;orders:string;estimatedReward:string}>`
    WITH owned AS (SELECT * FROM affiliate_links WHERE student_id=${user.id} AND owner_role=${user.role} AND (owner_role='student' OR NOT affiliate_product_owned_by(product_kind,product_id,student_id))),
    visits AS (SELECT v.* FROM affiliate_visits v JOIN owned l ON l.code=v.link_code),
    hits AS (SELECT link_code,count(*) clicks FROM visits GROUP BY link_code),
    sales AS (SELECT link_code,count(*) orders,sum(amount) estimated_reward FROM affiliate_reward_ledger WHERE student_id=${user.id} AND owner_role=${user.role} AND status IN ('pending','credited') GROUP BY link_code)
    SELECT l.code,l.title,l.product_kind kind,coalesce(h.clicks,0) clicks,coalesce(s.orders,0) orders,coalesce(s.estimated_reward,0) AS "estimatedReward"
    FROM owned l LEFT JOIN hits h ON h.link_code=l.code LEFT JOIN sales s ON s.link_code=l.code ORDER BY l.created_at DESC`.execute(db)
  ]);
  const links=stats.rows.map(r=>({code:r.code,title:r.title,kind:r.kind,url:affiliateCatalogue.linkUrl(r.code),clicks:Number(r.clicks),orders:Number(r.orders),estimatedReward:Number(r.estimatedReward)}));
  const totals=links.reduce((a,l)=>({clicks:a.clicks+l.clicks,orders:a.orders+l.orders,estimatedReward:a.estimatedReward+l.estimatedReward,activeLinks:a.activeLinks+1}),{clicks:0,orders:0,estimatedReward:0,activeLinks:0});
  return new Response(superjson.stringify({...catalogue,links,totals}),{headers:{"Cache-Control":"private, no-store"}});
 }catch(e){console.error("Affiliate dashboard failed",e);return new Response(superjson.stringify({error:"Unable to load affiliate dashboard"}),{status:400});}
}