import {db} from "../../../helpers/db";
import {getAdminServerSessionOrThrow} from "../../../helpers/getAdminSession";
import {sql} from "kysely";
import type {Month} from "./trends_GET.schema";
export async function handle(request:Request){
 try{await getAdminServerSessionOrThrow(request)}catch{return new Response(null,{status:403})}
 const {rows}=await sql<Month>`WITH flows AS (
 SELECT created_at AS dt, total_amount products,0 subscriptions,0 sponsorship, (total_amount>0)::int purchases,0 refunds
 FROM orders o WHERE status='completed' AND gateway_env IS DISTINCT FROM 'sandbox'
 AND payment_method<>'teacher_sponsored' AND NOT EXISTS(SELECT 1 FROM teacher_sponsored_enrollments t WHERE t.order_id=o.id)
 UNION ALL SELECT transaction_date,0,amount,0,0,0 FROM subscription_transactions WHERE status='completed'
 UNION ALL SELECT enrolled_at,0,0,commission_amount,0,0 FROM teacher_sponsored_enrollments WHERE payment_method IN ('balance_deduction','online_payment')
 UNION ALL SELECT coalesce(refunded_at,updated_at,created_at),0,0,0,0,total_amount FROM orders o WHERE status='refunded' AND gateway_env IS DISTINCT FROM 'sandbox'
 AND payment_method<>'teacher_sponsored' AND NOT EXISTS(SELECT 1 FROM teacher_sponsored_enrollments t WHERE t.order_id=o.id)
 UNION ALL SELECT coalesce(refunded_at,transaction_date),0,0,0,0,amount FROM subscription_transactions WHERE status='refunded'
), calendar AS (
 SELECT m, least(now(),((m+interval '1 month') AT TIME ZONE 'Asia/Kolkata')-interval '1 microsecond') AS cutoff
 FROM generate_series(date_trunc('month',(SELECT min(dt) FROM flows) AT TIME ZONE 'Asia/Kolkata'),date_trunc('month',now() AT TIME ZONE 'Asia/Kolkata'),interval '1 month') m
), totals AS (
 SELECT date_trunc('month',dt AT TIME ZONE 'Asia/Kolkata') AS m,sum(products) products,sum(subscriptions) subscriptions,sum(sponsorship) sponsorship,sum(purchases) purchases,sum(refunds) refunds FROM flows WHERE dt<=now() GROUP BY 1
), active AS (
 SELECT c.m,s.id,s.auto_renew,s.end_date,s.status,c.cutoff,paid.amount,
 paid.amount / CASE WHEN paid.amount=1 THEN 1 WHEN paid.billing_cycle='yearly' THEN 12 WHEN paid.billing_cycle='quarterly' THEN 3 ELSE 1 END AS monthly
 FROM calendar c JOIN teacher_subscriptions s ON s.start_date<=c.cutoff AND s.end_date>c.cutoff
 JOIN subscription_plans p ON p.id=s.plan_id AND p.price>0
 LEFT JOIN LATERAL (SELECT t.amount,plan.billing_cycle FROM subscription_transactions t JOIN subscription_plans plan ON plan.id=t.plan_id
 WHERE t.subscription_id=s.id AND t.status='completed' AND t.amount>0 AND t.transaction_date<=c.cutoff ORDER BY t.transaction_date DESC,t.id DESC LIMIT 1) paid ON true
 WHERE (c.cutoff<now() OR s.status='active')
), stats AS (
 SELECT m,sum(monthly) mrr,count(amount) paid,count(*) filter(where auto_renew and amount is not null) renewing,
 count(*) filter(where amount is null) missing,count(*) filter(where amount=1) introductory,
 count(*) filter(where amount is not null and auto_renew is not true and end_date<=cutoff+interval '30 days') expiring
 FROM active GROUP BY m
)
SELECT to_char(c.m,'YYYY-MM') AS month,products,subscriptions,sponsorship,purchases,refunds,mrr,paid,renewing,missing,introductory,expiring
FROM calendar c LEFT JOIN totals USING(m) LEFT JOIN stats USING(m) ORDER BY c.m`.execute(db);
 const data=rows.map(row=>Object.fromEntries(Object.entries(row).map(([key,val])=>[key,key==='month'?val:Number(val??0)])));
 return Response.json(data,{headers:{"Cache-Control":"private, no-store"}});
}