import { sql } from "kysely";
import { db } from "./db";
import { AUTOPILOT_CHANNELS } from "./getAutopilotSettings";

/**
 * Spend and conversions per autopilot channel for any IST date range, with a
 * day or week series for the Channels tab. Spend: the cost of real (not shadow)
 * messages created in the range, plus the Tcoin offers they carried. A
 * conversion: a completed order credited to a message on that channel (the
 * buyer clicked it in the 72 hours before buying), counted on the order's date.
 * A WhatsApp message rescued by email counts as email, the channel it went on.
 * Paid orders have a total above 0; free ones are counted apart. Take is what
 * Testkart keeps, worked out as on the Overview tab. Server-only.
 */

export type AutopilotChannel = (typeof AUTOPILOT_CHANNELS)[number];

export type ChannelTotals = {
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  messageSpend: number;
  offerSpend: number;
  paidOrders: number;
  freeOrders: number;
  buyers: number;
  sales: number;
  take: number;
};

export type ChannelBucket = {
  /** First day of the bucket, YYYY-MM-DD in IST. */
  start: string;
  channels: Record<AutopilotChannel, { sent: number; spend: number; paidOrders: number; sales: number; take: number }>;
};

export type AutopilotChannelStats = {
  from: string;
  to: string;
  grain: "day" | "week";
  channels: Record<AutopilotChannel, ChannelTotals>;
  all: ChannelTotals;
  series: ChannelBucket[];
};

type Row = Record<string, unknown>;
const pick = (row: Row, snake: string): unknown =>
  snake in row ? row[snake] : row[snake.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())];
const num = (row: Row, key: string) => Number(pick(row, key) ?? 0) || 0;
const str = (row: Row, key: string) => String(pick(row, key) ?? "");

const emptyTotals = (): ChannelTotals => ({
  sent: 0,
  delivered: 0,
  opened: 0,
  clicked: 0,
  messageSpend: 0,
  offerSpend: 0,
  paidOrders: 0,
  freeOrders: 0,
  buyers: 0,
  sales: 0,
  take: 0,
});

const isChannel = (value: string): value is AutopilotChannel => (AUTOPILOT_CHANNELS as readonly string[]).includes(value);

const DAY_MS = 24 * 60 * 60 * 1000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Every bucket start from `from` to `to`, so days with nothing still show as zero. */
function bucketStarts(from: string, to: string, grain: "day" | "week"): string[] {
  let start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (grain === "week") {
    const weekday = (new Date(start).getUTCDay() + 6) % 7;
    start -= weekday * DAY_MS;
  }
  const step = grain === "week" ? 7 * DAY_MS : DAY_MS;
  const out: string[] = [];
  for (let at = start; at <= end; at += step) out.push(iso(at));
  return out;
}

export function channelStatsGrain(from: string, to: string): "day" | "week" {
  return (Date.parse(to) - Date.parse(from)) / DAY_MS > 92 ? "week" : "day";
}

export async function getAutopilotChannelStats(from: string, to: string): Promise<AutopilotChannelStats> {
  const grain = channelStatsGrain(from, to);
  const unit = sql.lit(grain);
  const start = sql`(${from}::date::timestamp AT TIME ZONE 'Asia/Kolkata')`;
  const end = sql`((${to}::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata')`;
  const bucket = (column: ReturnType<typeof sql.ref>) =>
    sql`to_char(date_trunc(${unit}, ${column} AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD')`;

  const messages = await sql<Row>`
    SELECT ${bucket(sql.ref("m.created_at"))} AS bucket, m.channel::text AS channel,
      count(*) FILTER (WHERE m.sent_at IS NOT NULL)::int AS sent,
      count(*) FILTER (WHERE m.delivered_at IS NOT NULL)::int AS delivered,
      count(*) FILTER (WHERE m.opened_at IS NOT NULL OR m.read_at IS NOT NULL)::int AS opened,
      count(*) FILTER (WHERE m.first_clicked_at IS NOT NULL)::int AS clicked,
      coalesce(sum(m.cost_paise), 0)::float AS paise
    FROM rev_messages m
    WHERE m.shadow = false AND m.created_at >= ${start} AND m.created_at < ${end}
    GROUP BY 1, 2
  `.execute(db);

  const offers = await sql<Row>`
    SELECT ${bucket(sql.ref("o.created_at"))} AS bucket, m.channel::text AS channel,
      coalesce(sum(o.cost_rupees), 0)::float AS rupees
    FROM rev_offers o JOIN rev_messages m ON m.id = o.message_id
    WHERE o.shadow = false AND o.created_at >= ${start} AND o.created_at < ${end}
    GROUP BY 1, 2
  `.execute(db);

  const orders = await sql<Row>`
    WITH credited AS (
      SELECT o.id, o.user_id, o.created_at, o.total_amount::numeric AS amt, m.channel::text AS channel,
        coalesce(
          (SELECT sum((oi.price_at_purchase - coalesce(oi.discount_amount, 0)) * oi.platform_fee_percentage / 100)
             FROM order_items oi WHERE oi.order_id = o.id),
          o.total_amount * coalesce(o.platform_fee_percentage, 28) / 100
        ) AS take
      FROM orders o JOIN rev_messages m ON m.id = o.attributed_message_id
      WHERE o.status = 'completed' AND o.created_at >= ${start} AND o.created_at < ${end}
    )
    SELECT ${bucket(sql.ref("created_at"))} AS bucket, channel,
      count(*) FILTER (WHERE amt > 0)::int AS paid_orders,
      count(*) FILTER (WHERE amt <= 0)::int AS free_orders,
      coalesce(sum(amt) FILTER (WHERE amt > 0), 0)::float AS sales,
      coalesce(sum(take) FILTER (WHERE amt > 0), 0)::float AS take
    FROM credited
    GROUP BY 1, 2
  `.execute(db);

  const buyers = await sql<Row>`
    SELECT coalesce(m.channel::text, 'all') AS channel, count(DISTINCT o.user_id)::int AS buyers
    FROM orders o JOIN rev_messages m ON m.id = o.attributed_message_id
    WHERE o.status = 'completed' AND o.total_amount > 0 AND o.created_at >= ${start} AND o.created_at < ${end}
    GROUP BY GROUPING SETS ((m.channel), ())
  `.execute(db);

  const totals = Object.fromEntries(AUTOPILOT_CHANNELS.map((c) => [c, emptyTotals()])) as Record<AutopilotChannel, ChannelTotals>;
  const series: ChannelBucket[] = bucketStarts(from, to, grain).map((startDay) => ({
    start: startDay,
    channels: Object.fromEntries(
      AUTOPILOT_CHANNELS.map((c) => [c, { sent: 0, spend: 0, paidOrders: 0, sales: 0, take: 0 }])
    ) as ChannelBucket["channels"],
  }));
  const byStart = new Map(series.map((b) => [b.start, b]));

  for (const row of messages.rows) {
    const channel = str(row, "channel");
    if (!isChannel(channel)) continue;
    const t = totals[channel];
    const spend = num(row, "paise") / 100;
    t.sent += num(row, "sent");
    t.delivered += num(row, "delivered");
    t.opened += num(row, "opened");
    t.clicked += num(row, "clicked");
    t.messageSpend += spend;
    const b = byStart.get(str(row, "bucket"))?.channels[channel];
    if (b) {
      b.sent += num(row, "sent");
      b.spend += spend;
    }
  }
  for (const row of offers.rows) {
    const channel = str(row, "channel");
    if (!isChannel(channel)) continue;
    const rupees = num(row, "rupees");
    totals[channel].offerSpend += rupees;
    const b = byStart.get(str(row, "bucket"))?.channels[channel];
    if (b) b.spend += rupees;
  }
  for (const row of orders.rows) {
    const channel = str(row, "channel");
    if (!isChannel(channel)) continue;
    const t = totals[channel];
    t.paidOrders += num(row, "paid_orders");
    t.freeOrders += num(row, "free_orders");
    t.sales += num(row, "sales");
    t.take += num(row, "take");
    const b = byStart.get(str(row, "bucket"))?.channels[channel];
    if (b) {
      b.paidOrders += num(row, "paid_orders");
      b.sales += num(row, "sales");
      b.take += num(row, "take");
    }
  }

  const all = emptyTotals();
  for (const channel of AUTOPILOT_CHANNELS) {
    const t = totals[channel];
    (Object.keys(all) as (keyof ChannelTotals)[]).forEach((key) => {
      if (key !== "buyers") all[key] += t[key];
    });
  }
  for (const row of buyers.rows) {
    const channel = str(row, "channel");
    if (channel === "all") all.buyers = num(row, "buyers");
    else if (isChannel(channel)) totals[channel].buyers = num(row, "buyers");
  }

  return { from, to, grain, channels: totals, all, series };
}
