import { db } from "../../../helpers/db";
import { normalizePaymentMode, orderGateway } from "../../../helpers/orderAttribution";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { verifyPayUPayment } from "../../../helpers/verifyPayUPayment";
import { ensureOrderCompletionSideEffects } from "../../../helpers/ensureOrderCompletionSideEffects";
import { neverReachedPayU, PAYU_NOT_FOUND_COLUMNS, unpaidOrderStatus } from "../../../helpers/extractPayUFailure";
import { settleCashfreeOrder } from "../../../helpers/cashfreeOrders";
import { schema, OutputType } from "./reconcile_POST.schema";
import superjson from "superjson";
import { sql } from "kysely";
import { type OrderStatus } from "../../../helpers/schema";

export async function handle(request: Request) {
  try {
    // 1. Verify admin authentication
    await getAdminServerSessionOrThrow(request);

    // 2. Parse and validate input
    const json = superjson.parse(await request.text());
    const { orderId } = schema.parse(json);

    // 3. Fetch the order to perform initial checks
    const order = await db
      .selectFrom("orders")
      .select(["id", "status", "paymentTransactionId", "userId", "paymentMethod", "createdAt"])
      .where("id", "=", orderId)
      .executeTakeFirst();

    if (!order) {
      return new Response(
        superjson.stringify({
          success: false,
          message: "Order not found",
          order: null,
        } satisfies OutputType),
        { status: 404 }
      );
    }
    if (order.paymentMethod === "cashfree") {
      // Re-reads the order and its payments from Cashfree and applies them, the same path the webhook takes.
      const result = await settleCashfreeOrder(order.id);
      const changed = result.orderStatus !== order.status;
      return new Response(
        superjson.stringify({
          success: changed,
          message: changed ? `Cashfree: ${result.message} Order is now '${result.orderStatus}'.` : `Cashfree: ${result.message}`,
          order: { id: order.id, previousStatus: order.status, newStatus: result.orderStatus },
        } satisfies OutputType)
      );
    }
    if (orderGateway(order.paymentMethod) === "cashfree") {
      return new Response(
        superjson.stringify({
          success: false,
          message: "This is a live class autopay payment. It settles from the Cashfree subscription; check it under 1:1 live classes.",
          order: { id: order.id, previousStatus: order.status, newStatus: order.status },
        } satisfies OutputType),
        { status: 400 }
      );
    }
    if (order.status === "completed" || order.status === "refunded") {
      return new Response(
        superjson.stringify({
          success: false,
          message: `Order is already ${order.status}`,
          order: {
            id: order.id,
            previousStatus: order.status,
            newStatus: order.status,
          },
        } satisfies OutputType),
        { status: 400 }
      );
    }

    if (!order.paymentTransactionId) {
      return new Response(
        superjson.stringify({
          success: false,
          message: "Order does not have a payment transaction ID",
          order: null,
        } satisfies OutputType),
        { status: 400 }
      );
    }

    // 4. Call verifyPayUPayment helper
    const verificationResult = await verifyPayUPayment(order.paymentTransactionId);

    // A pending order PayU has no record of after 30 minutes never reached the payment page and closes as cancelled.
    const neverStarted = order.status === "pending" && neverReachedPayU(verificationResult.status, order.createdAt);

    if (!verificationResult.success && verificationResult.status !== "failure" && !neverStarted) {
      // Technical error, or not found on an order too recent or no longer pending
      return new Response(
        superjson.stringify({
          success: false,
          message: `Payment verification failed: ${verificationResult.error || verificationResult.status}`,
          order: {
            id: order.id,
            previousStatus: order.status,
            newStatus: order.status,
          },
          verificationDetails: verificationResult,
        } satisfies OutputType),
        { status: 400 }
      );
    }
        let finalStatus = "pending" as OrderStatus;
    let updated = false;
    let previousStatus: OrderStatus = order.status;

    // 5. Database transaction with row-level locking
    await db.transaction().execute(async (trx) => {
      // Lock the order row
      const lockedOrder = await trx
        .selectFrom("orders")
        .select(["status", "userId"])
        .where("id", "=", orderId)
        .forUpdate()
        .executeTakeFirst();
      // Re-check status inside transaction. "refunded" is also terminal —
      // don't let a stale PayU response flip a refunded order back to
      // completed/failed.
      if (!lockedOrder || lockedOrder.status === "completed" || lockedOrder.status === "refunded") {
        finalStatus = lockedOrder?.status || "pending";
        return; // Already processed by another request
      }

      previousStatus = lockedOrder.status;

      if (verificationResult.status === "success") {
        // Payment Successful
        await trx
          .updateTable("orders")
          .set({ status: "completed", paymentMode: normalizePaymentMode(verificationResult.mode) })
          .where("id", "=", orderId)
          .execute();

        // Clear user's cart
        await trx
          .deleteFrom("cartItems")
          .where("userId", "=", lockedOrder.userId)
          .execute();

        // Increment studentsEnrolled for purchased mock tests
        // Note: We use a subquery to find relevant mock tests from orderItems
        await trx
          .updateTable("mockTests")
          .set({ studentsEnrolled: sql`students_enrolled + 1` })
          .where(
            "id",
            "in",
            trx
              .selectFrom("orderItems")
              .select("mockTestId")
              .where("orderId", "=", orderId)
              .where("mockTestId", "is not", null)
          )
          .execute();

        finalStatus = "completed";
        updated = true;
      } else if (verificationResult.status === "failure") {
        // A pending order closes as cancelled or failed by PayU's answer. An order that is already
        // cancelled or failed keeps its status, so a re-check only brings PayU's reason up to date.
        const unpaidStatus: OrderStatus =
          lockedOrder.status === "pending" ? unpaidOrderStatus(verificationResult.failure) : lockedOrder.status;
        await trx
          .updateTable("orders")
          .set({ status: unpaidStatus, ...verificationResult.failure })
          .where("id", "=", orderId)
          .execute();

        finalStatus = unpaidStatus;
        updated = true;
      } else if (neverStarted && lockedOrder.status === "pending") {
        await trx
          .updateTable("orders")
          .set({ status: "cancelled", ...PAYU_NOT_FOUND_COLUMNS })
          .where("id", "=", orderId)
          .execute();

        finalStatus = "cancelled";
        updated = true;
      }
      // If status is pending/other from PayU, we leave the order as pending
    });

    // 6. Handle side effects for completed orders
    if (updated && finalStatus === "completed") {
      try {
        await ensureOrderCompletionSideEffects(orderId);
      } catch (sideEffectsError) {
        console.error(`[ReconcileOrder] Order ${orderId} reconciled to completed, but side effects failed:`, sideEffectsError);
      }
    }

    // 7. Return response
    if (updated) {
      return new Response(
        superjson.stringify({
          success: true,
          message:
            previousStatus === finalStatus
              ? `Order stays '${finalStatus}'. PayU's reason is up to date.`
              : `Order successfully reconciled to '${finalStatus}'`,
          order: {
            id: orderId,
            previousStatus: previousStatus,
            newStatus: finalStatus,
          },
          verificationDetails: verificationResult,
        } satisfies OutputType)
      );
    } else {
      return new Response(
        superjson.stringify({
          success: false,
          message: `Order status remained '${finalStatus}'. PayU status: ${verificationResult.status}`,
          order: {
            id: orderId,
            previousStatus: previousStatus,
            newStatus: finalStatus,
          },
          verificationDetails: verificationResult,
        } satisfies OutputType)
      );
    }
  } catch (error) {
    console.error("[ReconcileOrder] Error:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 500,
    });
  }
}