import { db } from "./db";
import type { Json } from "./schema";

/** Records one Cashfree webhook delivery. Never throws: a logging failure must not fail the webhook. */
export async function logCashfreeWebhook(args: {
  channel: "pg" | "subscription";
  rawBody: string;
  signatureOk?: boolean;
  eventType?: string | null;
  gatewayRef?: string | null;
  orderId?: number | null;
  outcome: string;
}): Promise<void> {
  try {
    let payload: Json | null = null;
    if (args.signatureOk) {
      try {
        payload = JSON.parse(args.rawBody) as Json;
      } catch {
        payload = null;
      }
    }
    await db
      .insertInto("cashfreeWebhookEvents")
      .values({
        channel: args.channel,
        eventType: args.eventType ?? null,
        gatewayRef: args.gatewayRef ?? null,
        orderId: args.orderId ?? null,
        signatureOk: !!args.signatureOk,
        outcome: args.outcome.slice(0, 300),
        payload,
      })
      .execute();
  } catch (error) {
    console.error("[cashfreeWebhookLog] could not record a webhook:", error);
  }
}
