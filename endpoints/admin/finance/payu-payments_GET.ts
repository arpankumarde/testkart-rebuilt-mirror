import {matchPayuCosts} from "../../../helpers/matchPayuCosts";
import type {Entry} from "../orders/payu-settlements_GET.schema";
import {db} from "../../../helpers/db";
import {sql} from "kysely";
import {teacherItemDiscountSql} from "../../../helpers/teacherEarningsSql";
import {getAdminServerSessionOrThrow} from "../../../helpers/getAdminSession";
import {hasAdminModule} from "../../../helpers/adminPermissions";
import {istPeriod,istCalendarDate} from "../../../helpers/istReporting";
import {schema} from "./payu-payments_GET.schema";
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}});
export async function handle(request:Request){
  try{
    const {permissions}=await getAdminServerSessionOrThrow(request);
    if(!hasAdminModule(permissions,["finance"]))return reply({error:"Finance access required."},403);
  }catch{return reply({error:"Sign in required."},401)}
  const input=schema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if(!input.success)return reply({error:"Choose a valid date range."},400);
  const {period,startDate,endDate}=input.data;
  const {startDate:a,endDate:b}=istPeriod(period,startDate,endDate);
  const {rows}=await sql<{ref:string|null;gateway:string|null;amount:string;income:string|null;stamp:Date}>`
    SELECT o.payment_transaction_id AS ref,o.gateway_payment_id AS gateway,o.total_amount AS amount,o.paid_at AS stamp,
      CASE WHEN o.bundle_id IS NOT NULL THEN (o.total_amount+coalesce(o.tcoins_redeemed,0))*o.platform_fee_percentage/100
      ELSE (SELECT CASE WHEN count(*)=count(oi.platform_fee_percentage)
        THEN sum((oi.price_at_purchase*oi.quantity-${teacherItemDiscountSql("oi","o")})*oi.platform_fee_percentage/100) END
        FROM order_items oi WHERE oi.order_id=o.id) END AS income
    FROM orders o
    WHERE o.status='completed' AND o.payment_method='payu' AND o.total_amount>0
      AND o.paid_at IS NOT NULL AND o.gateway_env IS DISTINCT FROM 'sandbox'
      AND NOT EXISTS (SELECT 1 FROM teacher_sponsored_enrollments t WHERE t.order_id=o.id)
      ${a?sql`AND o.paid_at>=${a}`:sql``} ${b?sql`AND o.paid_at<${b}`:sql``}
    UNION ALL
    SELECT transaction_id,NULL,amount,transaction_date,amount FROM subscription_transactions
    WHERE payment_method IN ('payu','payu_recurring') AND status='completed' AND amount>0 AND transaction_date IS NOT NULL
      ${a?sql`AND transaction_date>=${a}`:sql``} ${b?sql`AND transaction_date<${b}`:sql``}
    ORDER BY stamp
  `.execute(db);
  const payments=rows.map(r=>({ref:r.ref,gateway:r.gateway,amount:Math.round(Number(r.amount)*100),income:r.income==null?null:Math.round(Number(r.income)*100),day:istCalendarDate(new Date(r.stamp))}));
  const entries=payments.length?(await sql<{entry:Entry}>`select e as entry from payu_saved_transfers p
    cross join lateral jsonb_array_elements(p.report->'entries') e
    where p.settled_day>=${payments[0].day}::date and lower(e->>'action')='capture'`.execute(db)).rows.map(r=>r.entry):[];
  const {rows:[info]}=await sql<{synced:Date|null}>`select max(synced_at) as synced from payu_report_days`.execute(db);
  return reply({total:payments.length,synced:info.synced, ...matchPayuCosts(payments,entries)});
}