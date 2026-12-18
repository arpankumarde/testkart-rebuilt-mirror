import { sql } from "kysely";
import { db } from "./db";
import { getAutopilotSettings } from "./getAutopilotSettings";
import { getAiProviderSettings } from "./getAiProviderSettings";
import type { AiProvider } from "./aiModels";
import { isInGlobalHoldout } from "./isInGlobalHoldout";
import { recordOrderOutcome } from "./recordOrderOutcome";
import { getAutopilotDashboard } from "./autopilotDashboardData";
import { sendEmail } from "./sendEmail";
import { lookupPayUTransactions } from "./lookupPayUTransactions";
import { runAutopilotEngine } from "./autopilotEngine";
import { runLiveTeachingSweep } from "./liveTeachingSweep";
import { postToGoogleChat } from "./postToGoogleChat";
import type { AutopilotCheckStatus } from "./schema";

/**
 * Scheduled job, every 15 minutes, the whole autopilot in one job because the
 * project is at Floot's 10-job limit. Every run: the playbook engine
 * (helpers/autopilotEngine: enrol, send and rescue refused WhatsApp messages,
 * so a failed payment hears back in about 15 minutes; each pass is logged in
 * autopilot_runs). Once an hour (the first run after :00):
 * 1. Attribution: drops a click cookie that points at someone else's message
 *    and credits orders to a message the buyer clicked on another device in
 *    the 72 hours before.
 * 2. Outcomes: backfills payment_succeeded and payment_failed events from
 *    orders, so funnel_events always matches the orders table.
 * 3. Data checks, written to autopilot_checks; a check that turns to fail
 *    posts to Google Chat (GOOGLE_CHAT_AUTOPILOT_WEBHOOK_URL).
 *    The ai_balance check reads the DeepSeek balance and posts whenever it
 *    turns low, runs out or is topped up again.
 * 4. At 09:00 IST, the daily digest to the same Chat space.
 * 5. On the 1st at 03:00 IST, retention: events older than 13 months are
 *    rolled into funnel_daily and deleted; checks and run logs older than 90
 *    days go.
 * Each step is caught on its own so one failure does not stop the rest.
 */

type Row = Record<string, unknown>;
const pick = (row: Row | undefined, snake: string): unknown => {
  if (!row) return undefined;
  if (snake in row) return row[snake];
  return row[snake.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())];
};
const num = (row: Row | undefined, key: string) => Number(pick(row, key) ?? 0) || 0;

const postToChat = postToGoogleChat;

async function fixAttribution(): Promise<void> {
  await sql`
    UPDATE orders o SET attributed_message_id = NULL, attributed_intent_id = NULL
    WHERE o.attributed_message_id IS NOT NULL AND o.created_at > now() - interval '7 days'
      AND NOT EXISTS (
        SELECT 1 FROM rev_messages m
        WHERE m.id = o.attributed_message_id AND (m.user_id IS NULL OR m.user_id = o.user_id)
      )
  `.execute(db);
  await sql`
    UPDATE orders o SET attributed_intent_id = m.intent_id
    FROM rev_messages m
    WHERE o.attributed_message_id = m.id AND o.attributed_intent_id IS NULL AND m.intent_id IS NOT NULL
      AND o.created_at > now() - interval '7 days'
  `.execute(db);
  await sql`
    UPDATE orders o SET attributed_message_id = sub.mid, attributed_intent_id = sub.iid
    FROM (
      SELECT o2.id AS oid, m.id AS mid, m.intent_id AS iid
      FROM orders o2
      JOIN LATERAL (
        SELECT id, intent_id FROM rev_messages
        WHERE user_id = o2.user_id AND shadow = false
          AND first_clicked_at <= o2.created_at AND first_clicked_at > o2.created_at - interval '72 hours'
        ORDER BY first_clicked_at DESC LIMIT 1
      ) m ON true
      WHERE o2.attributed_message_id IS NULL AND o2.created_at > now() - interval '7 days'
    ) sub
    WHERE o.id = sub.oid
  `.execute(db);
}

async function backfillOutcomes(): Promise<void> {
  const succeeded = await sql<Row>`
    SELECT o.id FROM orders o
    WHERE o.status = 'completed' AND o.updated_at > now() - interval '48 hours'
      AND NOT EXISTS (SELECT 1 FROM funnel_events e WHERE e.order_id = o.id AND e.event = 'payment_succeeded')
    ORDER BY o.id LIMIT 500
  `.execute(db);
  for (const row of succeeded.rows) await recordOrderOutcome(num(row, "id"), "payment_succeeded", { backfilled: true });

  const failed = await sql<Row>`
    SELECT o.id FROM orders o
    WHERE o.status IN ('failed', 'cancelled') AND o.total_amount > 0 AND o.updated_at > now() - interval '48 hours'
      AND NOT EXISTS (SELECT 1 FROM funnel_events e WHERE e.order_id = o.id AND e.event = 'payment_failed')
    ORDER BY o.id LIMIT 500
  `.execute(db);
  for (const row of failed.rows) await recordOrderOutcome(num(row, "id"), "payment_failed");
}

type Check = {
  key: string;
  status: AutopilotCheckStatus;
  value: number | null;
  detail: Record<string, string | number | boolean | null>;
};

const band = (value: number, warnAbove: number, failAbove: number): AutopilotCheckStatus =>
  value > failAbove ? "fail" : value > warnAbove ? "warn" : "pass";

/**
 * Orders we marked failed or cancelled in the last 72 hours whose money PayU
 * actually captured. They are flagged, not completed: an admin reconciles each
 * one from Transactions, so enrolment never changes without someone looking.
 */
async function capturedButFailed(): Promise<Check> {
  const rows = await sql<Row>`
    SELECT id, payment_transaction_id FROM orders
    WHERE status IN ('failed', 'cancelled') AND payment_method = 'payu' AND total_amount > 0
      AND payment_transaction_id IS NOT NULL AND created_at > now() - interval '72 hours'
    ORDER BY id DESC LIMIT 200
  `.execute(db);
  const byTxn = new Map(rows.rows.map((row) => [String(pick(row, "payment_transaction_id")), num(row, "id")]));
  const captured: number[] = [];
  const txnids = [...byTxn.keys()];
  for (let i = 0; i < txnids.length; i += 25) {
    const batch = txnids.slice(i, i + 25);
    const result = await lookupPayUTransactions(batch);
    if (!result.ok) {
      return { key: "payu_captured_but_failed", status: "warn", value: null, detail: { error: result.status } };
    }
    for (const txnid of batch) {
      if (result.transactions[txnid]?.status === "success") captured.push(byTxn.get(txnid)!);
    }
  }
  return {
    key: "payu_captured_but_failed",
    status: captured.length > 0 ? "fail" : "pass",
    value: captured.length,
    detail: { orders: captured.slice(0, 20).join(", "), checked: txnids.length },
  };
}

const AI_BALANCE_FLOOR: Record<string, number> = { USD: 5, CNY: 35 };

/**
 * DeepSeek balance. Low means under the floor or under three days of the last
 * 24 hours' spend (read from this check's own value a day ago), whichever is
 * higher. Fail means used up or unavailable: AI then runs on the fallback in
 * helpers/aiChatCompletion. Claude has no balance to read with a normal key, so
 * a used-up Claude balance is only reported by that fallback's own alert.
 */
async function aiBalance(): Promise<Check> {
  const key = "ai_balance";
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) return { key, status: "fail", value: null, detail: { configured: false } };
  const response = await fetch("https://api.deepseek.com/user/balance", {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return { key, status: "warn", value: null, detail: { error: response.status } };
  const data = (await response.json()) as {
    is_available?: boolean;
    balance_infos?: { currency?: string; total_balance?: string }[];
  };
  const info = data.balance_infos?.[0];
  const currency = info?.currency ?? "USD";
  const balance = Number(info?.total_balance ?? 0) || 0;
  const dayAgo = await sql<Row>`
    SELECT value FROM autopilot_checks
    WHERE check_key = 'ai_balance' AND value IS NOT NULL AND ran_at <= now() - interval '23 hours'
    ORDER BY ran_at DESC LIMIT 1
  `.execute(db);
  const before = dayAgo.rows[0] ? Number(pick(dayAgo.rows[0], "value")) : NaN;
  const dailySpend = Number.isFinite(before) && before > balance ? Math.round((before - balance) * 100) / 100 : null;
  const lowBelow = Math.max(AI_BALANCE_FLOOR[currency] ?? 5, (dailySpend ?? 0) * 3);
  return {
    key,
    status: data.is_available === false || balance <= 0 ? "fail" : balance < lowBelow ? "warn" : "pass",
    value: balance,
    detail: { currency, dailySpend, lowBelow: Math.round(lowBelow * 100) / 100 },
  };
}

function aiBalanceMessage(check: Check, activeProvider: AiProvider): string {
  const currency = String(check.detail.currency ?? "");
  const amount = check.value === null ? "unknown" : `${check.value.toFixed(2)} ${currency}`;
  const spend = typeof check.detail.dailySpend === "number" ? check.detail.dailySpend : null;
  const topUp = "Top up at https://platform.deepseek.com/top_up";
  if (check.status === "fail") {
    return [
      "*DeepSeek balance is used up*",
      activeProvider === "claude"
        ? `Balance: ${amount}. Teacher and admin AI tools run on Claude, so nothing changes now, but DeepSeek cannot step in if Claude fails.`
        : `Balance: ${amount}. Teacher and admin AI tools are running on Floot AI (Floot credits) until it is topped up.`,
      topUp,
    ].join("\n");
  }
  if (check.status === "warn") {
    if (check.value === null) return `*DeepSeek balance could not be read* (status ${check.detail.error ?? "unknown"})`;
    const days = spend && spend > 0 ? ` - about ${Math.max(1, Math.floor((check.value ?? 0) / spend))} day(s) at the last 24 hours' spend of ${spend} ${currency}` : "";
    return ["*DeepSeek balance is low*", `Balance: ${amount}${days}.`, topUp].join("\n");
  }
  return `*DeepSeek balance is back to normal*: ${amount}`;
}

async function runChecks(): Promise<Check[]> {
  const checks: Check[] = [];
  const settings = await getAutopilotSettings();
  const start = settings.trackingStartedAt ? new Date(settings.trackingStartedAt) : null;
  if (!start) {
    for (const key of ["attribution_coverage", "checkout_events_match_orders", "payment_events_match_orders"]) {
      checks.push({ key, status: "pass", value: null, detail: { notStarted: true } });
    }
  }

  if (start) {
  const coverage = await sql<Row>`
    SELECT count(*)::int AS total,
           count(*) FILTER (WHERE first_touch_source IS NOT NULL OR client_source IN ('android_app', 'ios_app'))::int AS known
    FROM orders
    WHERE status = 'completed' AND total_amount > 0 AND created_at > now() - interval '24 hours'
      AND created_at >= ${start}
  `.execute(db);
  const total = num(coverage.rows[0], "total");
  const known = num(coverage.rows[0], "known");
  const percent = total > 0 ? Math.round((known / total) * 100) : null;
  checks.push({
    key: "attribution_coverage",
    status: percent === null || percent >= 95 ? "pass" : percent >= 80 ? "warn" : "fail",
    value: percent,
    detail: { total, known },
  });
  }

  const hourly = await sql<Row>`
    SELECT
      (SELECT count(*)::int FROM funnel_events
        WHERE occurred_at >= date_trunc('hour', now()) - interval '1 hour' AND occurred_at < date_trunc('hour', now())) AS last_hour,
      (SELECT (count(*) / 7.0)::float FROM funnel_events
        WHERE occurred_at >= date_trunc('hour', now()) - interval '1 hour' - interval '7 days'
          AND occurred_at < date_trunc('hour', now()) - interval '1 day'
          AND extract(hour FROM occurred_at) = extract(hour FROM date_trunc('hour', now()) - interval '1 hour')) AS usual
  `.execute(db);
  const lastHour = num(hourly.rows[0], "last_hour");
  const usual = num(hourly.rows[0], "usual");
  const ratio = usual >= 20 ? lastHour / usual : null;
  checks.push({
    key: "events_per_hour",
    status: ratio === null || ratio >= 0.6 ? "pass" : ratio >= 0.4 ? "warn" : "fail",
    value: lastHour,
    detail: { usual: Math.round(usual) },
  });

  if (start) {
  const checkout = await sql<Row>`
    SELECT count(*)::int AS missing FROM orders o
    WHERE o.payment_method IN ('payu', 'wallet') AND o.total_amount > 0
      AND o.created_at > now() - interval '24 hours' AND o.created_at < now() - interval '10 minutes'
      AND o.created_at >= ${start}
      AND NOT EXISTS (SELECT 1 FROM funnel_events e WHERE e.order_id = o.id AND e.event = 'checkout_started')
  `.execute(db);
  const missingCheckout = num(checkout.rows[0], "missing");
  checks.push({ key: "checkout_events_match_orders", status: band(missingCheckout, 0, 2), value: missingCheckout, detail: {} });

  const payment = await sql<Row>`
    SELECT count(*)::int AS backfilled FROM funnel_events e
    JOIN orders o ON o.id = e.order_id
    WHERE e.event = 'payment_succeeded' AND e.amount > 0 AND e.props->>'backfilled' = 'true'
      AND e.occurred_at > now() - interval '24 hours' AND o.created_at >= ${start}
  `.execute(db);
  const backfilled = num(payment.rows[0], "backfilled");
  checks.push({ key: "payment_events_match_orders", status: band(backfilled, 0, 2), value: backfilled, detail: {} });
  }

  const sent = await db
    .selectFrom("revMessages")
    .select(["userId"])
    .where("shadow", "=", false)
    .where("sentAt", ">", sql<Date>`now() - interval '24 hours'`)
    .where("userId", "is not", null)
    .execute();
  const leaks = settings.holdoutSalt
    ? sent.filter((m) => m.userId !== null && isInGlobalHoldout(m.userId, settings.holdoutSalt, settings.holdoutPercent)).length
    : 0;
  checks.push({ key: "holdout_leaks", status: leaks > 0 ? "fail" : "pass", value: leaks, detail: {} });

  const orphan = await sql<Row>`
    SELECT count(*)::int AS n FROM message_events
    WHERE provider = 'resend' AND message_id IS NULL AND raw->>'mid' IS NOT NULL
      AND occurred_at > now() - interval '24 hours'
  `.execute(db);
  const orphans = num(orphan.rows[0], "n");
  checks.push({ key: "sends_without_ledger", status: orphans > 0 ? "warn" : "pass", value: orphans, detail: {} });

  const receipts = await sql<Row>`
    SELECT count(*)::int AS n FROM message_events WHERE provider = 'resend' AND occurred_at > now() - interval '24 hours'
  `.execute(db);
  const receiptCount = num(receipts.rows[0], "n");
  const configured = Boolean((process.env as Record<string, string | undefined>).RESEND_WEBHOOK_SECRET);
  checks.push({
    key: "webhook_freshness",
    status: !configured ? "warn" : receiptCount > 0 ? "pass" : "fail",
    value: receiptCount,
    detail: { configured },
  });

  checks.push(await capturedButFailed());
  try {
    checks.push(await aiBalance());
  } catch (error) {
    checks.push({ key: "ai_balance", status: "warn", value: null, detail: { error: error instanceof Error ? error.message.slice(0, 80) : "unknown" } });
  }

  return checks;
}

async function saveChecks(checks: Check[]): Promise<void> {
  const previous = await sql<Row>`
    SELECT DISTINCT ON (check_key) check_key, status::text AS status
    FROM autopilot_checks ORDER BY check_key, ran_at DESC
  `.execute(db);
  const before = new Map(previous.rows.map((row) => [String(pick(row, "check_key")), String(pick(row, "status"))]));

  await db
    .insertInto("autopilotChecks")
    .values(checks.map((c) => ({ checkKey: c.key, status: c.status, value: c.value === null ? null : String(c.value), detail: c.detail })))
    .execute();

  const newlyFailing = checks.filter((c) => c.key !== "ai_balance" && c.status === "fail" && before.get(c.key) !== "fail");
  if (newlyFailing.length > 0) {
    const lines = newlyFailing.map((c) => `- ${c.key.replace(/_/g, " ")}: ${c.value ?? "n/a"}`);
    await postToChat(["*Autopilot data check failing*", ...lines, "<https://testkart.in/admin/autopilot|Open the Autopilot page>"].join("\n"));
  }

  const balance = checks.find((c) => c.key === "ai_balance");
  const balanceBefore = before.get("ai_balance") ?? "pass";
  if (balance && balance.status !== balanceBefore) {
    const { aiProvider } = await getAiProviderSettings();
    await postToChat(aiBalanceMessage(balance, aiProvider));
  }
}

async function emailDigest(lines: string[]): Promise<void> {
  const recipients = await sql<Row>`
    SELECT email FROM admins WHERE is_active IS NOT FALSE AND 'autopilot' = ANY(permissions)
  `.execute(db);
  const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const plain = lines.map((line) => line.replace(/<([^|>]+)\|([^>]+)>/g, "$2: $1").replace(/\*/g, ""));
  const html =
    `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1f2937;line-height:1.6">` +
    plain.map((line, index) => (index === 0 ? `<h2 style="font-size:18px">${escape(line)}</h2>` : `<p>${escape(line)}</p>`)).join("") +
    `</div>`;
  for (const row of recipients.rows) {
    const to = String(pick(row, "email") ?? "");
    if (!to) continue;
    await sendEmail({ to, subject: plain[0], html, text: plain.join("\n") });
  }
}

async function sendDigest(): Promise<void> {
  const d = await getAutopilotDashboard(1);
  const inr = (v: number) => `Rs ${Math.round(v).toLocaleString("en-IN")}`;
  const failing = d.checks.filter((c) => c.status !== "pass").map((c) => c.key.replace(/_/g, " "));
  const funnel = d.funnel.map((s) => `${s.label}: ${s.count}`).join(" | ");
  const lines = [
    "*Revenue autopilot - last 24 hours*",
    `Paid orders ${d.kpis.paidOrders}, sales ${inr(d.kpis.gmv)}, Testkart take ${inr(d.kpis.take)}`,
    `Attributed to messages ${inr(d.kpis.attributedGmv)} (${d.kpis.attributedOrders} orders), messages sent ${d.kpis.messagesSent}, cost ${inr(d.kpis.messageCostRupees)}`,
    `Funnel: ${funnel}`,
    `Autopilot is ${d.settings.enabled ? (d.settings.shadow ? "on in shadow mode" : "on") : "off"}`,
    failing.length ? `Checks needing a look: ${failing.join(", ")}` : "All data checks pass",
    "<https://testkart.in/admin/autopilot|Open the Autopilot page>",
  ];
  await postToChat(lines.join("\n"));
  await emailDigest(lines);
}

async function applyRetention(): Promise<void> {
  await sql`
    INSERT INTO funnel_daily (day, event, platform, source, events, visitors, users)
    SELECT (occurred_at AT TIME ZONE 'Asia/Kolkata')::date, event, coalesce(platform, ''), coalesce(source, ''),
           count(*)::int, count(DISTINCT visitor_id)::int, count(DISTINCT user_id)::int
    FROM funnel_events WHERE occurred_at < now() - interval '13 months'
    GROUP BY 1, 2, 3, 4
    ON CONFLICT (day, event, platform, source) DO UPDATE
      SET events = funnel_daily.events + excluded.events,
          visitors = funnel_daily.visitors + excluded.visitors,
          users = funnel_daily.users + excluded.users
  `.execute(db);
  await sql`DELETE FROM funnel_events WHERE occurred_at < now() - interval '13 months'`.execute(db);
  await sql`DELETE FROM autopilot_checks WHERE ran_at < now() - interval '90 days'`.execute(db);
  await sql`DELETE FROM autopilot_runs WHERE started_at < now() - interval '90 days'`.execute(db);
}

async function step(name: string, work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    console.error(`[autopilotHourly] ${name} failed:`, error);
  }
}

export async function autopilotHourly(): Promise<void> {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  await step("engine", async () => {
    await runAutopilotEngine();
  });
  await step("liveTeaching", runLiveTeachingSweep);
  if (ist.getUTCMinutes() >= 15) return;
  await step("attribution", fixAttribution);
  await step("outcomes", backfillOutcomes);
  await step("checks", async () => saveChecks(await runChecks()));
  if (ist.getUTCHours() === 9) await step("digest", sendDigest);
  if (ist.getUTCDate() === 1 && ist.getUTCHours() === 3) await step("retention", applyRetention);
}