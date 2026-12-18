import { sql, type RawBuilder } from "kysely";
import { db } from "./db";
import type { AccountSide } from "./accountRows";
import { orderPlatform } from "./orderAttribution";
import type { SignupChannel, SignupDetail, SignupOrigin } from "./signupOrigin";

/**
 * Reads where accounts signed up from: the stored signup_source plus the
 * account's first "signup" funnel event (helpers/recordSignIn), which holds
 * the traffic source, tags and referrer of the visit. An event more than a day
 * after the account was made is not its sign-up and is ignored.
 */

const TABLES: Record<AccountSide, string> = { student: "students", teacher: "teachers" };

/* Order matters: a source we stored on purpose wins over the visit, and the
   narrow groups (AI, ads, email) come before the broad ones they overlap. */
const CHANNEL = sql<SignupChannel>`CASE
  WHEN a.signup_source IN ('odisha_jobs_teachapp', 'teacher_twin') THEN 'imported'
  WHEN a.signup_source = 'demo_request' THEN 'demo'
  WHEN ev.props->>'storeId' IS NOT NULL THEN 'store'
  WHEN a.signup_source IS NOT NULL THEN 'campaign'
  WHEN ev.user_id IS NULL THEN 'unknown'
  WHEN concat_ws(' ', ev.utm_source, ev.referrer_host) ~ '(chatgpt|openai|perplexity|gemini|copilot|claude)' THEN 'ai'
  WHEN ev.utm_medium IN ('paid', 'cpc', 'ppc', 'paid_social', 'paidsocial') THEN 'ads'
  WHEN ev.utm_medium = 'email' OR ev.utm_source = 'email' OR ev.referrer_host = 'com.google.android.gm' THEN 'email'
  WHEN starts_with(ev.source, 'share_') OR ev.utm_source = 'com.testkart.mocktest.courses.studynotes' THEN 'share'
  WHEN ev.utm_medium = 'social' OR ev.source = 'social' OR ev.utm_source IN ('fb', 'ig', 'th')
    OR concat_ws(' ', ev.utm_source, ev.referrer_host) ~ '(facebook|instagram|telegram|whatsapp|youtube|linkedin)' THEN 'social'
  WHEN ev.source = 'search' OR ev.referrer_host ~ '(googlequicksearchbox|search[.])' THEN 'search'
  WHEN ev.utm_source IS NOT NULL THEN 'campaign'
  WHEN ev.referrer_host IS NOT NULL THEN 'referral'
  WHEN ev.props->>'client' IN ('android_app', 'ios_app') THEN 'app'
  WHEN ev.visitor_id IS NULL THEN 'untracked'
  ELSE 'direct'
END`;

function originRows(side: AccountSide, ids?: number[]): RawBuilder<unknown> {
  const eventIds = ids ? sql`AND fe.user_id IN (${sql.join(ids)})` : sql``;
  const accountIds = ids ? sql`WHERE a.id IN (${sql.join(ids)})` : sql``;
  return sql`
    SELECT a.id, a.signup_source, ev.utm_source, ev.utm_medium, ev.utm_campaign,
      ev.referrer_host, ev.visitor_id, ev.props, ${CHANNEL} AS channel
    FROM ${sql.table(TABLES[side])} a
    LEFT JOIN (
      SELECT DISTINCT ON (fe.user_id) fe.user_id, fe.occurred_at, fe.source, fe.utm_source, fe.utm_medium,
        fe.utm_campaign, fe.referrer_host, fe.visitor_id, fe.props
      FROM funnel_events fe
      WHERE fe.event = 'signup' AND fe.user_id IS NOT NULL ${eventIds}
      ORDER BY fe.user_id, fe.occurred_at, fe.id
    ) ev ON ev.user_id = a.id AND (a.created_at IS NULL OR ev.occurred_at < a.created_at + interval '1 day')
    ${accountIds}`;
}

/** A WHERE condition on the students or teachers table: signed up through this channel. */
export function signupChannelIs(side: AccountSide, channel: SignupChannel): RawBuilder<boolean> {
  return sql<boolean>`${sql.ref(`${TABLES[side]}.id`)} IN (
    SELECT o.id FROM (${originRows(side)}) o WHERE o.channel = ${channel}
  )`;
}

type OriginRow = {
  id: number;
  channel: SignupChannel;
  signupSource: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  referrerHost: string | null;
  visitorId: string | null;
  method: string | null;
  client: string | null;
  deviceType: string | null;
  device: string | null;
  storeId: string | null;
};

async function loadRows(side: AccountSide, ids: number[]): Promise<OriginRow[]> {
  if (ids.length === 0) return [];
  const result = await sql<OriginRow>`
    SELECT o.id, o.channel, o.signup_source, o.utm_source, o.utm_medium, o.utm_campaign, o.referrer_host, o.visitor_id,
      o.props->>'method' AS method, o.props->>'client' AS client, o.props->>'deviceType' AS device_type,
      o.props->>'device' AS device, o.props->>'storeId' AS store_id
    FROM (${originRows(side, ids)}) o`.execute(db);
  return result.rows;
}

const toOrigin = (row: OriginRow): SignupOrigin => ({
  channel: row.channel,
  storedSource: row.signupSource,
  utmSource: row.utmSource,
  utmMedium: row.utmMedium,
  utmCampaign: row.utmCampaign,
  referrerHost: row.referrerHost,
  method: row.method,
});

export async function loadSignupOrigins(side: AccountSide, ids: number[]): Promise<Map<number, SignupOrigin>> {
  return new Map((await loadRows(side, ids)).map((row) => [row.id, toOrigin(row)]));
}

/** The first listing or profile this browser opened, which is usually what brought them in. */
async function loadFirstView(visitorId: string | null): Promise<SignupDetail["firstView"]> {
  if (!visitorId) return null;
  const result = await sql<{ kind: string; title: string | null }>`
    SELECT v.entity_type AS kind, CASE v.entity_type
      WHEN 'mock_test' THEN (SELECT t.title FROM mock_tests t WHERE t.id = v.entity_id)
      WHEN 'live_test' THEN (SELECT t.title FROM live_tests t WHERE t.id = v.entity_id)
      WHEN 'course' THEN (SELECT t.title FROM courses t WHERE t.id = v.entity_id)
      WHEN 'digital_product' THEN (SELECT t.title FROM digital_products t WHERE t.id = v.entity_id)
      WHEN 'bundle' THEN (SELECT t.title FROM course_bundles t WHERE t.id = v.entity_id)
      WHEN 'teacher_profile' THEN (SELECT t.display_name FROM teachers t WHERE t.id = v.entity_id)
    END AS title
    FROM (
      SELECT s.entity_type, s.entity_id FROM storefront_events s
      WHERE s.session_id = ${visitorId} AND s.event_type = 'view'
      ORDER BY s.created_at, s.id LIMIT 1
    ) v`.execute(db);
  return result.rows[0] ?? null;
}

async function loadStoreName(storeId: string | null): Promise<string | null> {
  if (!storeId || !/^\d{1,9}$/.test(storeId)) return null;
  const store = await db.selectFrom("stores").select("handle").where("id", "=", Number(storeId)).executeTakeFirst();
  return store?.handle ?? null;
}

export async function loadSignupDetail(side: AccountSide, id: number): Promise<SignupDetail | null> {
  const [row] = await loadRows(side, [id]);
  if (!row) return null;
  const [firstView, storeName] = await Promise.all([loadFirstView(row.visitorId), loadStoreName(row.storeId)]);
  return {
    ...toOrigin(row),
    platform: row.client ? orderPlatform(row.client, row.deviceType) : null,
    device: row.device,
    storeName,
    firstView,
  };
}