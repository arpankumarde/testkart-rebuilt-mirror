import { sql } from "kysely";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { hasAdminModule } from "../../../helpers/adminPermissions";
import superjson from "superjson";
import {schema,type OutputType,type Summary,type AffiliateRow,type ProductRow,type RewardRow} from "./dashboard_GET.schema";
const n=(v:unknown)=>Number(v??0)||0;
export async function handle(request:Request):Promise<Response>{
 try{
  const admin=await getAdminServerSessionOrThrow(request);
  if(!hasAdminModule(admin.permissions,["finance"]))return new Response(superjson.stringify({error:"Forbidden"}),{status:403});
  const {range,role}=schema.parse(Object.fromEntries(new URL(request.url).searchParams.entries()));
  const days=range==="all"?null:Number(range.slice(0,-1));
  const start=new Date(days===null?0:Date.now()-days*86400000);
  const base=sql`WITH clicks AS (SELECT link_code,count(*) clicks FROM affiliate_visits WHERE clicked_at>=${start} GROUP BY link_code),
   rewards AS (SELECT * FROM affiliate_reward_ledger WHERE paid_at>=${start} AND (${role}='all' OR owner_role=${role})),
   sales AS (SELECT link_code,count(*) FILTER(WHERE status IN ('pending','credited')) orders,
     coalesce(sum(amount) FILTER(WHERE status='pending'),0) pending,
     coalesce(sum(amount) FILTER(WHERE status='credited'),0) credited,
     coalesce(sum(amount) FILTER(WHERE status='reversed'),0) reversed,
     coalesce(sum(eligible_platform_share) FILTER(WHERE status IN ('pending','credited')),0) platform_share
     FROM rewards GROUP BY link_code),
   events AS (SELECT l.student_id,l.owner_role,l.product_kind,l.product_id,l.title,l.created_at,coalesce(c.clicks,0) clicks,
     coalesce(s.orders,0) orders,coalesce(s.pending,0) pending,coalesce(s.credited,0) credited,
     coalesce(s.reversed,0) reversed,coalesce(s.platform_share,0) platform_share
     FROM affiliate_links l LEFT JOIN clicks c ON c.link_code=l.code LEFT JOIN sales s ON s.link_code=l.code
     WHERE (${role}='all' OR l.owner_role=${role}) AND (l.created_at>=${start} OR c.link_code IS NOT NULL OR s.link_code IS NOT NULL))`;
  const [summaryResult,affiliateResult,productResult,recentResult]=await Promise.all([
   sql<Summary>`${base} SELECT count(*) FILTER(WHERE created_at>=${start}) AS "newLinks",count(DISTINCT student_id) participants,
     coalesce(sum(clicks),0) clicks,coalesce(sum(orders),0) orders,coalesce(sum(pending),0) pending,coalesce(sum(credited),0) credited,
     coalesce(sum(reversed),0) reversed,coalesce(sum(platform_share),0) AS "platformShare",
     coalesce(sum(platform_share-pending-credited),0) AS "remainingShare" FROM events`.execute(db),
   sql<AffiliateRow>`${base} SELECT student_id AS "studentId",owner_role AS "ownerRole",CASE WHEN owner_role='teacher' THEN (SELECT NULLIF(BTRIM(t.display_name),'') FROM teachers t WHERE t.id=events.student_id) ELSE (SELECT NULLIF(BTRIM(s.display_name),'') FROM students s WHERE s.id=events.student_id) END AS "displayName",count(*) FILTER(WHERE created_at>=${start}) links,sum(clicks) clicks,sum(orders) orders,sum(pending) pending,sum(credited) credited FROM events GROUP BY student_id,owner_role ORDER BY sum(orders) DESC,sum(clicks) DESC,student_id LIMIT 50`.execute(db),
   sql<ProductRow>`${base} SELECT product_kind kind,product_id AS "productId",max(title) title,count(*) FILTER(WHERE created_at>=${start}) links,sum(clicks) clicks,sum(orders) orders,sum(pending+credited) rewards FROM events GROUP BY product_kind,product_id ORDER BY sum(orders) DESC,sum(clicks) DESC,product_id LIMIT 50`.execute(db),
   sql<{orderId:number;studentId:number;ownerRole:"student"|"teacher";displayName:string|null;title:string;paidAt:Date|string;amount:string;status:string}>`SELECT order_id AS "orderId",student_id AS "studentId",owner_role AS "ownerRole",CASE WHEN owner_role='teacher' THEN (SELECT NULLIF(BTRIM(t.display_name),'') FROM teachers t WHERE t.id=affiliate_reward_ledger.student_id) ELSE (SELECT NULLIF(BTRIM(s.display_name),'') FROM students s WHERE s.id=affiliate_reward_ledger.student_id) END AS "displayName",title,paid_at AS "paidAt",amount,status FROM affiliate_reward_ledger WHERE paid_at>=${start} AND (${role}='all' OR owner_role=${role}) ORDER BY paid_at DESC,order_id DESC LIMIT 100`.execute(db)
  ]);
  const s=summaryResult.rows[0];
  const summary:Summary={newLinks:n(s?.newLinks),participants:n(s?.participants),clicks:n(s?.clicks),orders:n(s?.orders),pending:n(s?.pending),credited:n(s?.credited),reversed:n(s?.reversed),platformShare:n(s?.platformShare),remainingShare:n(s?.remainingShare)};
  const output:OutputType={summary,affiliates:affiliateResult.rows.map(a=>({studentId:a.studentId,ownerRole:a.ownerRole,displayName:a.displayName,links:n(a.links),clicks:n(a.clicks),orders:n(a.orders),pending:n(a.pending),credited:n(a.credited)})),products:productResult.rows.map(r=>({kind:r.kind,productId:r.productId,title:r.title,links:n(r.links),clicks:n(r.clicks),orders:n(r.orders),rewards:n(r.rewards)})),recent:recentResult.rows.map((r):RewardRow=>({...r,paidAt:new Date(r.paidAt).toISOString(),amount:n(r.amount)}))};
  return new Response(superjson.stringify(output),{headers:{"Cache-Control":"private, no-store"}});
 }catch(e){console.error("Admin affiliate dashboard error",e);return new Response(superjson.stringify({error:"Unable to load affiliate reporting"}),{status:403});}
}