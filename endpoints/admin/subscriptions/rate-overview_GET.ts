import superjson from "superjson";
import { sql } from "kysely";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { mapFeeOverviewRow, type FeeOverviewDbRow } from "../../../helpers/adminFeeOverviewRow";
import { schema, type OutputType } from "./rate-overview_GET.schema";

const response = (body: unknown, status = 200) => new Response(superjson.stringify(body),
  { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);
    const params = new URL(request.url).searchParams;
    const parsed = schema.safeParse({ page: params.get("page") ?? "1", search: params.get("search") ?? "" });
    if (!parsed.success) return response({ error: "Invalid search or page." }, 400);
    const { page, search } = parsed.data;
    const pattern = "%" + search + "%";
    // The partial unique active-subscription index guarantees at most one active row per teacher.
    const result = await sql<FeeOverviewDbRow>`
      select t.id as teacher_id, t.display_name as name, coalesce(p.name, 'Free') as plan, p.catalog_version, s.end_date,
             p.platform_fee_percentage as standard, t.platform_fee_override as account_override,
             s.platform_fee_override as subscription_override, coalesce(s.payment_method = 'admin_trial', false) as is_trial,
             case when s.payment_method = 'admin_trial' then s.admin_note else null end as trial_note,
             a.marketplace_rate as agreement_marketplace, a.website_app_rate as agreement_website,
             a.note as agreement_note, a.created_at as agreement_date, a.expiry_mode as agreement_expiry_mode,
             a.expires_at as agreement_expires_at, a.subscription_id as agreement_subscription_id,
             a.website_approved as agreement_website_approved, a.app_approved as agreement_app_approved,
             case when p.price > 0 and s.payment_method is distinct from 'admin_trial' then s.id else null end as current_paid_subscription_id
      from teachers t
      left join teacher_subscriptions s on s.teacher_id = t.id and s.status = 'active' and s.end_date > now()
      left join subscription_plans p on p.id = s.plan_id
      left join lateral (
        select marketplace_rate, website_app_rate, note, created_at, expiry_mode, expires_at, subscription_id, website_approved, app_approved from teacher_education_fee_agreements
        where teacher_id = t.id and created_at <= now() order by id desc limit 1
      ) a on true
      where (p.price > 0 or s.payment_method = 'admin_trial' or s.platform_fee_override is not null
        or t.platform_fee_override is not null or a.marketplace_rate is not null or a.website_app_rate is not null
        or a.website_approved or a.app_approved)
        and (${search === ""} or t.display_name ilike ${pattern} or t.academy_name ilike ${pattern})
      order by lower(t.display_name), t.id
      limit 26 offset ${(page - 1) * 25}
    `.execute(db);
    const output: OutputType = { rows: result.rows.slice(0, 25).map(mapFeeOverviewRow), hasNext: result.rows.length > 25 };
    return response(output);
  } catch (error) {
    console.error("Subscription rate overview:", error);
    return response({ error: "Could not load subscription rate overview." }, 403);
  }
}