import { db } from "./db";
import type { OrderStatus } from "./schema";
import { verifyPayUPayment } from "./verifyPayUPayment";
import { normalizePaymentMode } from "./orderAttribution";
import { ensureOrderCompletionSideEffects } from "./ensureOrderCompletionSideEffects";
import { refundUnfulfilledLiveOrder } from "./liveCourseServer";

export type LiveSettleResult = { orderId: number; orderStatus: OrderStatus; message: string };

const LATE_PAYMENT_REFUNDED = "This payment came in after the order was closed, so it is being refunded in full.";
const UNFULFILLED_PAYMENT_REFUNDED =
  "This payment could not be used (you already have this course, or it closed), so it is being refunded in full.";

async function statusAfterSideEffects(orderId: number): Promise<LiveSettleResult> {
  await ensureOrderCompletionSideEffects(orderId);
  const after = await db.selectFrom("orders").select("status").where("id", "=", orderId).executeTakeFirst();
  if (after?.status === "refunded") return { orderId, orderStatus: "refunded", message: UNFULFILLED_PAYMENT_REFUNDED };
  return { orderId, orderStatus: after?.status ?? "completed", message: "Payment verified and order completed." };
}

/**
 * Brings a live class order paid through PayU in line with PayU's verify API: the student's return
 * to the live page and the package checkout settle use it, in case PayU's callback has not landed.
 * A payment PayU took for an order we already closed is refunded. Safe to call repeatedly.
 */
export async function settlePayuLiveOrder(orderId: number): Promise<LiveSettleResult> {
  const order = await db
    .selectFrom("orders")
    .select(["id", "status", "paymentMethod", "paymentTransactionId", "totalAmount"])
    .where("id", "=", orderId)
    .executeTakeFirst();
  if (!order) throw new Error("Order not found.");
  if (order.paymentMethod !== "payu" || !order.paymentTransactionId) throw new Error("This order was not paid through PayU.");
  if (order.status === "completed") return statusAfterSideEffects(order.id);
  if (order.status === "refunded") return { orderId: order.id, orderStatus: "refunded", message: "This order was refunded." };

  const verified = await verifyPayUPayment(order.paymentTransactionId);
  if (!verified.success) {
    return order.status === "pending"
      ? { orderId: order.id, orderStatus: "pending", message: "The payment is still being confirmed." }
      : { orderId: order.id, orderStatus: order.status, message: "The payment did not go through." };
  }

  if (verified.status === "success") {
    if (order.status === "cancelled" || order.status === "failed") {
      const refunded = await refundUnfulfilledLiveOrder({
        orderId: order.id,
        reason: `Paid after the order was ${order.status}.`,
        amount: Number(verified.amount ?? order.totalAmount),
      });
      return refunded
        ? { orderId: order.id, orderStatus: "refunded", message: LATE_PAYMENT_REFUNDED }
        : { orderId: order.id, orderStatus: order.status, message: "This payment came in after the order was closed. Support will refund it." };
    }
    if (verified.amount != null && Math.abs(Number(verified.amount) - Number(order.totalAmount)) > 0.009) {
      console.error(`[payuLiveOrders] Amount mismatch on order ${order.id}: PayU ${verified.amount}, ours ${order.totalAmount}. Not completing.`);
      return { orderId: order.id, orderStatus: order.status, message: "The paid amount does not match this order. Please contact support." };
    }
    await db
      .updateTable("orders")
      .set({
        status: "completed",
        paymentMode: normalizePaymentMode(verified.mode),
        ...(verified.mihpayid ? { gatewayPaymentId: verified.mihpayid } : {}),
        paidAt: new Date(),
        updatedAt: new Date(),
      })
      .where("id", "=", order.id)
      .where("status", "=", "pending")
      .execute();
    return statusAfterSideEffects(order.id);
  }

  if (verified.status === "failure" && order.status === "pending") {
    await db
      .updateTable("orders")
      .set({ status: "failed", ...(verified.failure ?? {}), updatedAt: new Date() })
      .where("id", "=", order.id)
      .where("status", "=", "pending")
      .execute();
    return { orderId: order.id, orderStatus: "failed", message: "The payment did not go through." };
  }
  if (order.status !== "pending") return { orderId: order.id, orderStatus: order.status, message: "The payment did not go through." };
  return { orderId: order.id, orderStatus: "pending", message: "The payment is still being confirmed." };
}
