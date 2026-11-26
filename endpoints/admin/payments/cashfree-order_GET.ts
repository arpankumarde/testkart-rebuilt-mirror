import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { schema, type OutputType } from "./cashfree-order_GET.schema";

/** What Cashfree reported about one order, for the Transactions detail sheet. */
export async function handle(request: Request) {
  try {
    await getAdminServerSessionOrThrow(request);
    const { orderId } = schema.parse(Object.fromEntries(new URL(request.url).searchParams));

    const [events, refunds, disputes, webhooks] = await Promise.all([
      db
        .selectFrom("cashfreeReconEvents")
        .select([
          "eventType",
          "eventStatus",
          "eventAmount",
          "serviceCharge",
          "serviceTax",
          "eventSettlementAmount",
          "paymentGroup",
          "cfPaymentId",
          "eventTime",
          "settlementUtr",
          "settlementDate",
        ])
        .where("orderId", "=", orderId)
        .orderBy("eventTime", "asc")
        .execute(),
      db
        .selectFrom("paymentRefunds")
        .select(["refundId", "amount", "status", "statusDescription", "source", "createdBy", "createdAt", "processedAt"])
        .where("orderId", "=", orderId)
        .orderBy("createdAt", "asc")
        .execute(),
      db
        .selectFrom("paymentDisputes")
        .select(["gatewayDisputeId", "disputeType", "status", "amount", "reason", "respondBy", "createdAt"])
        .where("orderId", "=", orderId)
        .orderBy("createdAt", "asc")
        .execute(),
      db
        .selectFrom("cashfreeWebhookEvents")
        .select(["eventType", "outcome", "signatureOk", "receivedAt"])
        .where("orderId", "=", orderId)
        .orderBy("receivedAt", "desc")
        .limit(20)
        .execute(),
    ]);

    const output: OutputType = {
      events: events.map((e) => ({
        eventType: e.eventType,
        eventStatus: e.eventStatus,
        amount: Number(e.eventAmount ?? 0),
        fee: Number(e.serviceCharge ?? 0) + Number(e.serviceTax ?? 0),
        settlementAmount: e.eventSettlementAmount === null ? null : Number(e.eventSettlementAmount),
        paymentGroup: e.paymentGroup,
        cfPaymentId: e.cfPaymentId,
        eventTime: e.eventTime,
        settlementUtr: e.settlementUtr,
        settlementDate: e.settlementDate,
      })),
      refunds: refunds.map((r) => ({ ...r, amount: Number(r.amount) })),
      disputes: disputes.map((d) => ({ ...d, amount: d.amount === null ? null : Number(d.amount) })),
      webhooks,
    };
    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("[CashfreeOrder] Failed:", error);
    const message = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: message }), { status: 400 });
  }
}
