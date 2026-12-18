import { sql, type Kysely, type Transaction } from "kysely";
import { db } from "./db";
import { orderPlatform, type OrderClientDeviceType, type OrderClientSource } from "./orderAttribution";
import type { DB } from "./schema";
import type { SubmissionClientInfo } from "./submissionClientInfo";
import {
  SUBMISSIONS_PAGE_SIZE,
  type OutputType,
  type StoreSubmission,
  type SubmissionKind,
} from "../endpoints/admin/store-submissions/list_GET.schema";

const CLIENT_COLUMNS = [
  "client_source",
  "client_device_type",
  "client_app_version",
  "client_user_agent",
  "client_ip",
  "client_os_name",
  "client_os_version",
  "client_browser_name",
  "client_browser_version",
  "client_device_brand",
  "client_device_model",
  "client_screen",
  "client_referrer",
  "traffic_source",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "referrer_host",
  "landing_path",
] as const;

const clientOf = (table: string) => sql.join(CLIENT_COLUMNS.map((column) => sql.ref(`${table}.${column}`)));
/** A paid seat is added by the database once the payment completes, so its details are on the form response. */
const registrationClient = sql.join(
  CLIENT_COLUMNS.map((column) => sql`coalesce(${sql.ref(`er.${column}`)}, ${sql.ref(`fr.${column}`)})`)
);
const answerOfKind = (kind: "email" | "phone") => sql`(
  select r.answers ->> (q ->> 'id') from jsonb_array_elements(r.fields) q where q ->> 'kind' = ${kind} limit 1)`;

type Row = SubmissionClientInfo &
  Omit<StoreSubmission, "store" | "client"> & { handle: string | null; storeName: string | null; matches: number };

const toSubmission = (row: Row): StoreSubmission => ({
  key: row.key,
  kind: row.kind,
  createdAt: row.createdAt,
  name: row.name,
  email: row.email,
  phone: row.phone,
  title: row.title,
  store: row.handle ? { handle: row.handle, name: row.storeName || row.handle } : null,
  orderId: row.orderId,
  amount: row.amount,
  paymentStatus: row.paymentStatus,
  trafficSource: row.trafficSource,
  utmSource: row.utmSource,
  utmMedium: row.utmMedium,
  utmCampaign: row.utmCampaign,
  referrerHost: row.referrerHost,
  landingPath: row.landingPath,
  // Contact messages saved only the IP before the other details were added.
  client:
    row.clientSource || row.clientIp
      ? {
          source: (row.clientSource ?? "web") as OrderClientSource,
          platform: orderPlatform(row.clientSource, row.clientDeviceType),
          deviceType: (row.clientDeviceType ?? "unknown") as OrderClientDeviceType,
          osName: row.clientOsName,
          osVersion: row.clientOsVersion,
          browserName: row.clientBrowserName,
          browserVersion: row.clientBrowserVersion,
          deviceBrand: row.clientDeviceBrand,
          deviceModel: row.clientDeviceModel,
          appVersion: row.clientAppVersion,
          screen: row.clientScreen,
          referrer: row.clientReferrer,
          userAgent: row.clientUserAgent,
          ip: row.clientIp,
        }
      : null,
});

/**
 * Everything sent through teachers' websites (form responses, event registrations and contact
 * messages), newest first, with the device and source behind it. For Testkart's team only. The
 * answers and message text belong to the teacher and are not returned.
 */
export async function loadStoreSubmissions(
  { kind, search, page }: { kind?: SubmissionKind | null; search?: string | null; page: number },
  executor: Kysely<DB> | Transaction<DB> = db
): Promise<OutputType> {
  const term = search?.toLowerCase();
  const { rows } = await sql<Row>`
    with submissions as (
      select 'form-' || r.id as key, case when f.event_id is null then 'form' else 'event' end as kind, r.created_at,
        coalesce(nullif(trim(st.display_name), ''), left(r.answers ->> (r.fields -> 0 ->> 'id'), 100)) as name,
        coalesce(${answerOfKind("email")}, st.email) as email,
        coalesce(${answerOfKind("phone")}, st.mobile_number) as phone,
        coalesce(r.form_title, f.title) as title, f.teacher_id, r.order_id,
        r.amount::float8 as amount, o.status::text as payment_status, ${clientOf("r")}
      from teach_form_responses r
      join teach_forms f on f.id = r.form_id
      left join orders o on o.id = r.order_id
      left join students st on st.id = r.student_id
      where not exists (select 1 from store_event_registrations er where er.order_id = r.order_id)
      union all
      select 'event-' || er.id, 'event', er.created_at, er.name, er.email, er.phone, ev.title, s.teacher_id, er.order_id,
        coalesce(o.total_amount, 0)::float8, o.status::text, ${registrationClient}
      from store_event_registrations er
      join store_events ev on ev.id = er.event_id
      join stores s on s.id = ev.store_id
      left join orders o on o.id = er.order_id
      left join teach_form_responses fr on fr.order_id = er.order_id
      union all
      select 'message-' || m.id, 'message', m.created_at, m.name, m.email, m.phone, null, s.teacher_id, null,
        0::float8, null, ${clientOf("m")}
      from store_messages m
      join stores s on s.id = m.store_id
    )
    select x.*, site.handle, coalesce(nullif(trim(t.academy_name), ''), t.display_name) as store_name,
      (count(*) over ())::int as matches
    from submissions x
    left join stores site on site.teacher_id = x.teacher_id
    left join teachers t on t.id = x.teacher_id
    where true
    ${kind ? sql`and x.kind = ${kind}` : sql``}
    ${
      term
        ? sql`and strpos(lower(concat_ws(' ', x.name, x.email, x.phone, x.title, x.client_ip, site.handle, t.academy_name, t.display_name)), ${term}) > 0`
        : sql``
    }
    order by x.created_at desc, x.key
    limit ${SUBMISSIONS_PAGE_SIZE} offset ${(page - 1) * SUBMISSIONS_PAGE_SIZE}`.execute(executor);
  return { rows: rows.map(toSubmission), total: rows[0]?.matches ?? 0 };
}