import { sql } from "kysely";
import { db } from "./db";
import {
  cashfreeGatewayEnv,
  fetchCashfreeRecon,
  fetchCashfreeSettlements,
  type CashfreeReconRow,
} from "./cashfree";
import { settleCashfreeOrder } from "./cashfreeOrders";
import { applyRefundStatus } from "./paymentRefunds";
import { fetchCashfreeSubscriptionPayments } from "./cashfreeSubscriptions";
import type { Json } from "./schema";

/*
 * Cashfree reconciliation. Pulls Cashfree's own ledger (POST /recon: payments, refunds, disputes,
 * chargebacks, adjustments, each with its settlement, fees and UTR) and its settlements into
 * cashfree_recon_events / cashfree_settlements, links each event to our order, settles orders
 * Cashfree says were paid, and refreshes refund statuses. What it cannot fix itself is listed by
 * getCashfreeReconIssues for the admin reconciliation page.
 */

/**
 * A recon refund row (r) is ours (p) when its refund id matches, or, since Cashfree's recon leaves
 * the refund id out, when it is for the same order and amount.
 */
const REFUND_MATCH = sql`(p.refund_id = r.refund_id OR (r.refund_id IS NULL AND p.order_id = r.order_id AND abs(p.amount - r.event_amount) < 0.01))`;

const DAY_MS = 24 * 60 * 60000;
const SCHEDULED_EVERY_MS = 6 * 60 * 60000;
const DEFAULT_WINDOW_DAYS = 10;

const num = (v: unknown): string | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(2) : null;
};
const date = (v: unknown): Date | null => {
  if (!v || typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const str = (v: unknown): string | null => (v === null || v === undefined || v === "" ? null : String(v));

const refundIdOf = (row: CashfreeReconRow): string | null => {
  const d = row.refund_details;
  return str(Array.isArray(d) ? d[0]?.refund_id : d?.refund_id);
};

/** Cashfree's own charges (e.g. mandate creation fees) come with no event type; they are adjustments. */
const eventTypeOf = (row: CashfreeReconRow): string => str(row.event_details?.event_type)?.toUpperCase() ?? "ADJUSTMENT";

/** Event ids from different event types share number spaces (a settlement's id is its settlement id), so the type is part of the key. */
function eventIdOf(row: CashfreeReconRow): string {
  const e = row.event_details ?? {};
  const id =
    str(e.event_id) ??
    [row.order_details?.order_id, row.payment_details?.cf_payment_id, refundIdOf(row), e.event_time].map((p) => p ?? "").join("|");
  return `${eventTypeOf(row)}:${id}`;
}

/**
 * Autopay (subscription) payments appear in recon under the subscription payment's payment_id
 * (CH_...), not our subscription id. Each recent mandate's payments are read to map those ids back
 * to our order (verified against a live AUTH payment on 01-12-2026).
 */
async function mapMandateOrders(unlinked: string[], since: Date): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (unlinked.length === 0) return map;
  const orders = await db
    .selectFrom("orders")
    .select(["id", "paymentTransactionId", "status", "totalAmount"])
    .where("paymentMethod", "=", "cashfree_mandate")
    .where("paymentTransactionId", "is not", null)
    .where("createdAt", ">", new Date(since.getTime() - 40 * DAY_MS))
    .orderBy("id", "asc")
    .execute();
  const bySubscription = new Map<string, typeof orders>();
  for (const o of orders) {
    const list = bySubscription.get(o.paymentTransactionId as string) ?? [];
    list.push(o);
    bySubscription.set(o.paymentTransactionId as string, list);
  }
  const wanted = new Set(unlinked);
  for (const [subscriptionId, subOrders] of bySubscription) {
    if (wanted.size === 0) break;
    try {
      const payments = await fetchCashfreeSubscriptionPayments(subscriptionId);
      for (const p of payments) {
        const cfOrderId = str(p.payment_id);
        if (!cfOrderId || !wanted.has(cfOrderId)) continue;
        const amount = Number(p.payment_amount ?? 0);
        const match =
          subOrders.find((o) => o.status === "completed" && Math.abs(Number(o.totalAmount) - amount) < 0.01) ??
          subOrders.find((o) => Math.abs(Number(o.totalAmount) - amount) < 0.01) ??
          subOrders[0];
        map.set(cfOrderId, match.id);
        wanted.delete(cfOrderId);
      }
    } catch (error) {
      console.warn(`[cashfreeRecon] payments of subscription ${subscriptionId}:`, error);
    }
  }
  return map;
}

export type ReconRunResult = {
  runId: number;
  eventsSynced: number;
  settlementsSynced: number;
  ordersHealed: number;
  refundsUpdated: number;
  error: string | null;
};

export async function syncCashfreeRecon(args: { trigger: "scheduled" | "admin"; days?: number }): Promise<ReconRunResult> {
  const env = cashfreeGatewayEnv();
  const end = new Date();
  const start = new Date(end.getTime() - (args.days ?? DEFAULT_WINDOW_DAYS) * DAY_MS);
  const run = await db
    .insertInto("cashfreeReconRuns")
    .values({ gatewayEnv: env, trigger: args.trigger, windowStart: start, windowEnd: end })
    .returning("id")
    .executeTakeFirstOrThrow();

  const result: ReconRunResult = { runId: run.id, eventsSynced: 0, settlementsSynced: 0, ordersHealed: 0, refundsUpdated: 0, error: null };
  try {
    const rows = await fetchCashfreeRecon(start, end);
    const gatewayOrderIds = [...new Set(rows.map((r) => str(r.order_details?.order_id)).filter((v): v is string => !!v))];
    const orders = gatewayOrderIds.length
      ? await db
          .selectFrom("orders")
          .select(["id", "paymentTransactionId"])
          .where("paymentTransactionId", "in", gatewayOrderIds)
          .where("paymentMethod", "in", ["cashfree", "cashfree_mandate"])
          .execute()
      : [];
    const orderByGatewayId = new Map(orders.map((o) => [o.paymentTransactionId as string, o.id]));
    const mandateOrders = await mapMandateOrders(
      gatewayOrderIds.filter((id) => !orderByGatewayId.has(id)),
      start
    );
    for (const [cfOrderId, orderId] of mandateOrders) orderByGatewayId.set(cfOrderId, orderId);

    for (const row of rows) {
      const e = row.event_details ?? {};
      const p = row.payment_details ?? {};
      const gatewayOrderId = str(row.order_details?.order_id);
      const eventType = eventTypeOf(row);
      const values = {
        gatewayEnv: env,
        eventType,
        eventStatus: str(e.event_status)?.toUpperCase() ?? null,
        saleType: str(e.sale_type),
        eventAmount: num(e.event_amount),
        eventSettlementAmount: num(e.event_settlement_amount),
        serviceCharge: num(e.event_service_charge ?? (eventType === "PAYMENT" ? p.payment_service_charge : null)),
        serviceTax: num(e.event_service_tax ?? (eventType === "PAYMENT" ? p.payment_service_tax : null)),
        eventTime: date(e.event_time),
        gatewayOrderId,
        orderId: gatewayOrderId ? orderByGatewayId.get(gatewayOrderId) ?? null : null,
        cfPaymentId: str(p.cf_payment_id),
        paymentGroup: str(p.payment_group),
        refundId: refundIdOf(row),
        cfSettlementId: str(row.settlement_details?.cf_settlement_id),
        settlementUtr: str(row.settlement_details?.settlement_utr ?? row.settlement_details?.utr),
        settlementDate: date(row.settlement_details?.settlement_date),
        raw: row as Json,
        syncedAt: new Date(),
      };
      await db
        .insertInto("cashfreeReconEvents")
        .values({ eventId: eventIdOf(row), ...values })
        .onConflict((oc) => oc.column("eventId").doUpdateSet(values))
        .execute();
      result.eventsSynced++;
    }

    const settlements = await fetchCashfreeSettlements(start, end);
    for (const s of settlements) {
      const id = str(s.cf_settlement_id);
      if (!id) continue;
      const values = {
        gatewayEnv: env,
        status: str(s.status),
        settlementUtr: str(s.settlement_utr),
        paymentFrom: date(s.payment_from),
        paymentTill: date(s.payment_till),
        initiatedOn: date(s.settlement_initiated_on),
        processedOn: date(s.settlement_processed_on),
        paymentAmount: num(s.payment_amount),
        serviceCharge: num(s.pg_service_charge),
        serviceTax: num(s.pg_service_tax),
        adjustment: num(s.adjustment),
        amountSettled: num(s.amount_settled),
        raw: s as Json,
        syncedAt: new Date(),
      };
      await db
        .insertInto("cashfreeSettlements")
        .values({ cfSettlementId: id, ...values })
        .onConflict((oc) => oc.column("cfSettlementId").doUpdateSet(values))
        .execute();
      result.settlementsSynced++;
    }

    // Cashfree took the money but our order is not completed: settle it (a late payment on a closed order is refunded there).
    const unsettled = await sql<{ id: number; status: string }>`
      SELECT DISTINCT o.id, o.status
      FROM cashfree_recon_events r JOIN orders o ON o.id = r.order_id
      WHERE r.gateway_env = ${env} AND r.event_type = 'PAYMENT' AND r.event_status = 'SUCCESS'
        AND o.payment_method = 'cashfree' AND o.status IN ('pending', 'failed', 'cancelled')
    `.execute(db);
    for (const o of unsettled.rows) {
      try {
        const settled = await settleCashfreeOrder(o.id);
        if (settled.orderStatus !== o.status) result.ordersHealed++;
      } catch (error) {
        console.error(`[cashfreeRecon] settling order ${o.id}:`, error);
      }
    }

    const refunds = await sql<{ refundId: string; eventStatus: string }>`
      SELECT p.refund_id, r.event_status
      FROM cashfree_recon_events r JOIN payment_refunds p ON ${REFUND_MATCH}
      WHERE r.gateway_env = ${env} AND r.event_type = 'REFUND' AND r.event_status IS NOT NULL AND r.event_status <> p.status
    `.execute(db);
    for (const r of refunds.rows) {
      await applyRefundStatus(r.refundId, { refund_status: r.eventStatus });
      result.refundsUpdated++;
    }
  } catch (error) {
    result.error = error instanceof Error ? error.message : String(error);
    console.error("[cashfreeRecon] sync failed:", error);
  }

  await db
    .updateTable("cashfreeReconRuns")
    .set({
      eventsSynced: result.eventsSynced,
      settlementsSynced: result.settlementsSynced,
      ordersHealed: result.ordersHealed,
      error: result.error,
      finishedAt: new Date(),
    })
    .where("id", "=", run.id)
    .execute();
  return result;
}

/** Sweep part: syncs at most every 6 hours. */
export async function runScheduledCashfreeRecon(): Promise<void> {
  const last = await db
    .selectFrom("cashfreeReconRuns")
    .select("startedAt")
    .where("gatewayEnv", "=", cashfreeGatewayEnv())
    .where("trigger", "=", "scheduled")
    .orderBy("startedAt", "desc")
    .limit(1)
    .executeTakeFirst();
  if (last && Date.now() - new Date(last.startedAt).getTime() < SCHEDULED_EVERY_MS) return;
  await syncCashfreeRecon({ trigger: "scheduled" });
}

export type ReconIssueKind =
  | "paid_not_completed"
  | "amount_mismatch"
  | "missing_at_cashfree"
  | "refund_outside_testkart"
  | "refund_not_final"
  | "dispute"
  | "stuck_pending"
  | "unlinked_event";

export type ReconIssue = {
  kind: ReconIssueKind;
  orderId: number | null;
  gatewayOrderId: string | null;
  amount: string | null;
  at: Date | null;
  detail: string;
};

/**
 * Everything that does not line up between our orders and Cashfree, oldest problems included,
 * for the env the site runs in now. Settlement lag is allowed for: an order is only "missing at
 * Cashfree" once 3 days have passed inside a window that has been synced.
 */
export async function getCashfreeReconIssues(): Promise<ReconIssue[]> {
  const env = cashfreeGatewayEnv();
  const { rows } = await sql<ReconIssue>`
    WITH synced AS (
      SELECT min(window_start) AS since FROM cashfree_recon_runs WHERE gateway_env = ${env} AND error IS NULL AND finished_at IS NOT NULL
    )
    SELECT 'paid_not_completed' AS kind, o.id AS order_id, r.gateway_order_id, r.event_amount::text AS amount, r.event_time AS at,
      'Cashfree took this payment, but the order is ' || o.status || ' here.' AS detail
    FROM cashfree_recon_events r JOIN orders o ON o.id = r.order_id
    WHERE r.gateway_env = ${env} AND r.event_type = 'PAYMENT' AND r.event_status = 'SUCCESS' AND o.status NOT IN ('completed', 'refunded')

    UNION ALL
    SELECT 'amount_mismatch', o.id, r.gateway_order_id, r.event_amount::text, r.event_time,
      'Cashfree has ' || r.event_amount || ', the order has ' || o.total_amount || '.'
    FROM cashfree_recon_events r JOIN orders o ON o.id = r.order_id
    WHERE r.gateway_env = ${env} AND r.event_type = 'PAYMENT' AND r.event_status = 'SUCCESS'
      AND o.payment_method = 'cashfree' AND abs(r.event_amount - o.total_amount) > 0.009

    UNION ALL
    SELECT 'missing_at_cashfree', o.id, o.payment_transaction_id, o.total_amount::text, o.paid_at,
      'Completed here, but Cashfree has no payment for it.'
    FROM orders o, synced
    WHERE o.payment_method = 'cashfree' AND o.gateway_env = ${env} AND o.status IN ('completed', 'refunded')
      AND o.total_amount > 0 AND synced.since IS NOT NULL
      AND o.paid_at > synced.since AND o.paid_at < now() - interval '3 days'
      AND NOT EXISTS (
        SELECT 1 FROM cashfree_recon_events r
        WHERE r.gateway_order_id = o.payment_transaction_id AND r.event_type = 'PAYMENT' AND r.event_status = 'SUCCESS'
      )

    UNION ALL
    SELECT 'refund_outside_testkart', r.order_id, r.gateway_order_id, r.event_amount::text, r.event_time,
      'Refund ' || coalesce(r.refund_id, '(no id)') || ' was made in the Cashfree dashboard, not from Testkart.'
    FROM cashfree_recon_events r
    WHERE r.gateway_env = ${env} AND r.event_type = 'REFUND'
      AND NOT EXISTS (SELECT 1 FROM payment_refunds p WHERE ${REFUND_MATCH})

    UNION ALL
    SELECT 'refund_not_final', p.order_id, o.payment_transaction_id, p.amount::text, p.created_at,
      'Refund ' || p.refund_id || ' is still ' || p.status || ' at Cashfree after 7 days.'
    FROM payment_refunds p JOIN orders o ON o.id = p.order_id
    WHERE p.gateway = 'cashfree' AND (p.gateway_env IS NULL OR p.gateway_env = ${env})
      AND p.status NOT IN ('SUCCESS', 'CANCELLED', 'FAILED') AND p.created_at < now() - interval '7 days'

    UNION ALL
    SELECT 'dispute', r.order_id, r.gateway_order_id, r.event_amount::text, r.event_time,
      initcap(lower(r.event_type)) || ' (' || coalesce(r.event_status, 'open') || ') on this payment.'
    FROM cashfree_recon_events r
    WHERE r.gateway_env = ${env} AND r.event_type IN ('DISPUTE', 'CHARGEBACK')

    UNION ALL
    SELECT 'dispute', d.order_id, d.gateway_order_id, d.amount::text, d.created_at,
      coalesce(d.dispute_type, 'Dispute') || ' ' || coalesce(d.status, '') || coalesce(' - ' || d.reason, '') ||
      coalesce('. Respond by ' || to_char(d.respond_by AT TIME ZONE 'Asia/Kolkata', 'DD-MM-YYYY'), '') || '.'
    FROM payment_disputes d
    WHERE coalesce(d.status, '') !~ '(WON|LOST|ACCEPTED|CLOSED|INSUFFICIENT_EVIDENCE)$'

    UNION ALL
    SELECT 'stuck_pending', o.id, o.payment_transaction_id, o.total_amount::text, o.created_at,
      'Pending for more than a day; the sweep has not closed it.'
    FROM orders o
    WHERE o.payment_method = 'cashfree' AND o.gateway_env = ${env} AND o.status = 'pending' AND o.created_at < now() - interval '26 hours'

    UNION ALL
    SELECT 'unlinked_event', NULL, r.gateway_order_id, r.event_amount::text, r.event_time,
      initcap(lower(r.event_type)) || ' at Cashfree that matches no Testkart order.'
    FROM cashfree_recon_events r
    WHERE r.gateway_env = ${env} AND r.order_id IS NULL AND r.event_type IN ('PAYMENT', 'REFUND')
      AND coalesce(r.event_status, 'SUCCESS') = 'SUCCESS'
    ORDER BY at DESC NULLS LAST
    LIMIT 300
  `.execute(db);
  return rows;
}

export type ReconSummary = {
  env: string;
  days: number;
  collected: number;
  payments: number;
  fees: number;
  refunded: number;
  settled: number;
  awaitingSettlement: number;
  lastRun: { startedAt: Date; finishedAt: Date | null; error: string | null; trigger: string } | null;
};

export async function getCashfreeReconSummary(days = 30): Promise<ReconSummary> {
  const env = cashfreeGatewayEnv();
  const since = new Date(Date.now() - days * DAY_MS);
  const totals = await sql<{ collected: string | null; payments: string; fees: string | null; refunded: string | null; awaiting: string | null }>`
    SELECT
      sum(event_amount) FILTER (WHERE event_type = 'PAYMENT' AND event_status = 'SUCCESS') AS collected,
      count(*) FILTER (WHERE event_type = 'PAYMENT' AND event_status = 'SUCCESS') AS payments,
      sum(coalesce(service_charge, 0) + coalesce(service_tax, 0)) FILTER (WHERE event_type IN ('PAYMENT', 'REFUND'))
        + coalesce(sum(event_amount) FILTER (WHERE event_type = 'ADJUSTMENT' AND sale_type = 'DEBIT' AND event_amount > 0), 0) AS fees,
      sum(event_amount) FILTER (WHERE event_type = 'REFUND') AS refunded,
      sum(event_amount) FILTER (WHERE event_type = 'PAYMENT' AND event_status = 'SUCCESS' AND cf_settlement_id IS NULL) AS awaiting
    FROM cashfree_recon_events WHERE gateway_env = ${env} AND event_time > ${since}
  `.execute(db);
  const settled = await db
    .selectFrom("cashfreeSettlements")
    .select((eb) => eb.fn.sum<string>("amountSettled").as("total"))
    .where("gatewayEnv", "=", env)
    .where("processedOn", ">", since)
    .executeTakeFirst();
  const lastRun = await db
    .selectFrom("cashfreeReconRuns")
    .select(["startedAt", "finishedAt", "error", "trigger"])
    .where("gatewayEnv", "=", env)
    .orderBy("startedAt", "desc")
    .limit(1)
    .executeTakeFirst();
  const t = totals.rows[0];
  return {
    env,
    days,
    collected: Number(t?.collected ?? 0),
    payments: Number(t?.payments ?? 0),
    fees: Number(t?.fees ?? 0),
    refunded: Number(t?.refunded ?? 0),
    settled: Number(settled?.total ?? 0),
    awaitingSettlement: Number(t?.awaiting ?? 0),
    lastRun: lastRun ?? null,
  };
}
