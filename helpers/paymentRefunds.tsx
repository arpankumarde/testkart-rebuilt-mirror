import { db } from "./db";
import { cashfreeGatewayEnv, fetchCashfreeRefund, type CashfreeRefund } from "./cashfree";

/*
 * One row per gateway refund we start (payment_refunds), whatever started it: an admin, an
 * automatic refund of an unusable payment, a live course refund or a shortfall refund. The refund
 * id is ours and fixed per purpose, so a retry updates the same row. Statuses are refreshed from
 * Cashfree by the sweep and by the refund webhook until they are final.
 */

export type RefundSource = "admin" | "auto" | "live_course" | "shortfall";

export const FINAL_REFUND_STATUSES = ["SUCCESS", "CANCELLED", "FAILED"];

export async function recordGatewayRefund(args: {
  orderId: number;
  refundId: string;
  amount: number;
  source: RefundSource;
  reason?: string | null;
  createdBy?: string | null;
  refund?: CashfreeRefund | null;
}): Promise<void> {
  const status = args.refund?.refund_status ?? "PENDING";
  await db
    .insertInto("paymentRefunds")
    .values({
      orderId: args.orderId,
      gateway: "cashfree",
      gatewayEnv: cashfreeGatewayEnv(),
      refundId: args.refundId,
      gatewayRefundId: args.refund?.cf_refund_id != null ? String(args.refund.cf_refund_id) : null,
      amount: args.amount.toFixed(2),
      status,
      statusDescription: args.refund?.status_description ?? null,
      source: args.source,
      reason: args.reason?.slice(0, 500) ?? null,
      createdBy: args.createdBy ?? null,
      processedAt: status === "SUCCESS" ? new Date() : null,
    })
    .onConflict((oc) =>
      oc.column("refundId").doUpdateSet({
        status,
        gatewayRefundId: args.refund?.cf_refund_id != null ? String(args.refund.cf_refund_id) : null,
        statusDescription: args.refund?.status_description ?? null,
        updatedAt: new Date(),
      })
    )
    .execute();
}

/** Applies a refund status read from Cashfree (API or webhook) to our row and the live course columns that mirror it. */
export async function applyRefundStatus(refundId: string, refund: Pick<CashfreeRefund, "refund_status" | "status_description" | "cf_refund_id">): Promise<void> {
  if (!refund.refund_status) return;
  const row = await db
    .updateTable("paymentRefunds")
    .set({
      status: refund.refund_status,
      statusDescription: refund.status_description ?? null,
      ...(refund.cf_refund_id != null ? { gatewayRefundId: String(refund.cf_refund_id) } : {}),
      ...(refund.refund_status === "SUCCESS" ? { processedAt: new Date() } : {}),
      updatedAt: new Date(),
    })
    .where("refundId", "=", refundId)
    .returning("source")
    .executeTakeFirst();
  if (row?.source === "live_course") {
    await db.updateTable("liveCourseEnrollments").set({ refundStatus: refund.refund_status }).where("refundId", "=", refundId).execute();
  } else if (row?.source === "shortfall") {
    await db
      .updateTable("liveCourseEnrollments")
      .set({ shortfallRefundStatus: refund.refund_status })
      .where("shortfallRefundId", "=", refundId)
      .execute();
  }
}

/** Sweep part: re-reads open refunds of the last 30 days from Cashfree until they are final. */
export async function refreshOpenRefunds(): Promise<void> {
  const env = cashfreeGatewayEnv();
  const open = await db
    .selectFrom("paymentRefunds")
    .innerJoin("orders", "orders.id", "paymentRefunds.orderId")
    .select(["paymentRefunds.refundId", "orders.paymentTransactionId", "orders.paymentMethod"])
    .where("paymentRefunds.gateway", "=", "cashfree")
    .where("paymentRefunds.status", "not in", FINAL_REFUND_STATUSES)
    .where("paymentRefunds.createdAt", ">", new Date(Date.now() - 30 * 24 * 60 * 60000))
    .where((eb) => eb.or([eb("paymentRefunds.gatewayEnv", "is", null), eb("paymentRefunds.gatewayEnv", "=", env)]))
    .where("orders.paymentMethod", "=", "cashfree")
    .orderBy("paymentRefunds.updatedAt", "asc")
    .limit(50)
    .execute();
  for (const r of open) {
    if (!r.paymentTransactionId) continue;
    try {
      const refund = await fetchCashfreeRefund(r.paymentTransactionId, r.refundId);
      await applyRefundStatus(r.refundId, refund);
    } catch (error) {
      console.warn(`[paymentRefunds] status for ${r.refundId}:`, error);
    }
  }
}
