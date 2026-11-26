import { db } from "../../../helpers/db";
import { isValidCashfreeWebhookSignature } from "../../../helpers/cashfree";
import { settleCashfreeOrder } from "../../../helpers/cashfreeOrders";
import { applyRefundStatus } from "../../../helpers/paymentRefunds";
import { logCashfreeWebhook } from "../../../helpers/cashfreeWebhookLog";
import type { Json } from "../../../helpers/schema";
import { schema, OutputType } from "./webhook_POST.schema";

const reply = (body: string, status = 200) => new Response(body, { status });

/**
 * Cashfree payment gateway webhook: payments, refunds and disputes. Every request is logged in
 * cashfree_webhook_events. Payment events are only a nudge: the order is re-read from Cashfree's
 * API before it changes. Register https://testkart.in/_api/payment/cashfree/webhook for payment,
 * refund and dispute events.
 */
export async function handle(request: Request) {
  const rawBody = await request.text();
  const log = { channel: "pg", rawBody } as Parameters<typeof logCashfreeWebhook>[0];
  try {
    const signature = request.headers.get("x-webhook-signature");
    const timestamp = request.headers.get("x-webhook-timestamp");

    if (!isValidCashfreeWebhookSignature(rawBody, timestamp, signature)) {
      console.error("[Cashfree Webhook] Rejected a request with a bad signature.");
      await logCashfreeWebhook({ ...log, signatureOk: false, outcome: "rejected: bad signature" });
      return reply("Invalid signature", 401);
    }
    log.signatureOk = true;

    let payload: unknown;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      await logCashfreeWebhook({ ...log, outcome: "ignored: not JSON" });
      return reply("OK");
    }

    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      // Cashfree's dashboard test ping and unrelated event types; acknowledge so they are not retried.
      await logCashfreeWebhook({ ...log, eventType: (payload as { type?: string })?.type ?? null, outcome: "ignored: unrecognised payload" });
      return reply("OK");
    }

    const { type, data } = parsed.data;
    log.eventType = type;
    const gatewayOrderId = data.order?.order_id ?? data.refund?.order_id ?? data.auto_refund?.order_id ?? data.order_details?.order_id ?? null;
    log.gatewayRef = gatewayOrderId;

    const order = gatewayOrderId
      ? await db
          .selectFrom("orders")
          .select(["id", "paymentMethod"])
          .where("paymentTransactionId", "=", gatewayOrderId)
          .where("paymentMethod", "in", ["cashfree", "cashfree_mandate"])
          .executeTakeFirst()
      : undefined;
    log.orderId = order?.id ?? null;

    if (data.dispute) {
      const d = data.dispute;
      const values = {
        orderId: order?.id ?? null,
        gatewayOrderId,
        amount: d.dispute_amount != null ? Number(d.dispute_amount).toFixed(2) : null,
        status: d.dispute_status ?? null,
        disputeType: d.dispute_type ?? null,
        reason: d.reason_description ?? null,
        respondBy: d.respond_by ? new Date(d.respond_by) : null,
        raw: payload as Json,
        updatedAt: new Date(),
      };
      await db
        .insertInto("paymentDisputes")
        .values({ gateway: "cashfree", gatewayDisputeId: d.dispute_id, ...values })
        .onConflict((oc) => oc.column("gatewayDisputeId").doUpdateSet(values))
        .execute();
      console.error(`[Cashfree Webhook] ${type} ${d.dispute_id} on ${gatewayOrderId}: ${d.dispute_status}`);
      await logCashfreeWebhook({ ...log, outcome: `dispute ${d.dispute_status ?? "recorded"}` });
      return reply(JSON.stringify({ received: true } satisfies OutputType));
    }

    if (data.refund) {
      await applyRefundStatus(data.refund.refund_id, {
        refund_status: data.refund.refund_status ?? "",
        status_description: data.refund.status_description ?? undefined,
        cf_refund_id: data.refund.cf_refund_id,
      });
      await logCashfreeWebhook({ ...log, outcome: `refund ${data.refund.refund_id} ${data.refund.refund_status ?? ""}`.trim() });
      return reply(JSON.stringify({ received: true } satisfies OutputType));
    }

    if (!order) {
      console.error(`[Cashfree Webhook] No order for Cashfree order ${gatewayOrderId} (${type})`);
      await logCashfreeWebhook({ ...log, outcome: "no matching order" });
      return reply("OK");
    }

    if (data.auto_refund || order.paymentMethod !== "cashfree") {
      // Cashfree's own auto-refunds and autopay orders are picked up by the reconciliation sync.
      await logCashfreeWebhook({ ...log, outcome: "recorded" });
      return reply(JSON.stringify({ received: true } satisfies OutputType));
    }

    const result = await settleCashfreeOrder(order.id);
    console.log(`[Cashfree Webhook] ${type} for order ${order.id}: ${result.orderStatus}`);
    await logCashfreeWebhook({ ...log, outcome: `order ${result.orderStatus}` });
    return reply(JSON.stringify({ received: true } satisfies OutputType));
  } catch (error) {
    console.error("[Cashfree Webhook] Failed:", error);
    await logCashfreeWebhook({ ...log, outcome: `error: ${error instanceof Error ? error.message : "unknown"}` });
    return reply("Webhook handling failed", 500);
  }
}
