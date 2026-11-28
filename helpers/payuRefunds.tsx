import { createHash } from "crypto";
import { db } from "./db";
import { PAYU_MODE } from "./_publicConfigs";
import { verifyPayUPayment } from "./verifyPayUPayment";
import type { RefundSource } from "./paymentRefunds";

/*
 * Refunds of PayU payments through PayU's cancel_refund_transaction API, used for live class
 * orders paid through PayU. Each refund is one payment_refunds row (gateway 'payu') under our own
 * refund id. PayU's token for the refund is derived from that id, so a retry sends the same token
 * and PayU refuses a second refund instead of paying out twice.
 */

const PAYU_TEST_URL = "https://test.payu.in/merchant/postservice.php?form=2";
const PAYU_PROD_URL = "https://info.payu.in/merchant/postservice.php?form=2";
const REQUEST_TIMEOUT_MS = 20000;

export const payuRefundToken = (refundId: string) => createHash("sha256").update(refundId).digest("hex").slice(0, 20);

type PayURefundResponse = { status?: number | string; msg?: string; request_id?: string | number | null; error_code?: number | string };

async function payuPaymentId(orderId: number, txnid: string): Promise<string> {
  const order = await db.selectFrom("orders").select("gatewayPaymentId").where("id", "=", orderId).executeTakeFirst();
  if (order?.gatewayPaymentId) return order.gatewayPaymentId;
  const verified = await verifyPayUPayment(txnid);
  if (!verified.success || verified.status !== "success" || !verified.mihpayid) {
    throw new Error("PayU has no successful payment for this order.");
  }
  await db.updateTable("orders").set({ gatewayPaymentId: verified.mihpayid }).where("id", "=", orderId).execute();
  return verified.mihpayid;
}

/** Asks PayU to refund part or all of an order's payment. Returns the status to show; PayU refunds start as PENDING. */
export async function startPayuRefund(args: {
  orderId: number;
  txnid: string;
  refundId: string;
  amount: number;
  source: RefundSource;
  reason?: string | null;
  createdBy?: string | null;
}): Promise<{ refundStatus: string }> {
  const existing = await db
    .selectFrom("paymentRefunds")
    .select("status")
    .where("refundId", "=", args.refundId)
    .where("gateway", "=", "payu")
    .executeTakeFirst();
  if (existing && existing.status !== "FAILED") return { refundStatus: existing.status };

  const key = process.env.PAYU_MERCHANT_KEY;
  const salt = process.env.PAYU_MERCHANT_SALT;
  if (!key || !salt) throw new Error("PayU is not configured on the server.");
  if (!(args.amount > 0)) throw new Error("Nothing to refund.");

  const mihpayid = await payuPaymentId(args.orderId, args.txnid);
  const command = "cancel_refund_transaction";
  const body = new URLSearchParams({
    key,
    command,
    var1: mihpayid,
    var2: payuRefundToken(args.refundId),
    var3: args.amount.toFixed(2),
    hash: createHash("sha512").update(`${key}|${command}|${mihpayid}|${salt}`).digest("hex"),
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let result: PayURefundResponse;
  try {
    const response = await fetch(PAYU_MODE === "production" ? PAYU_PROD_URL : PAYU_TEST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`PayU answered ${response.status}.`);
    result = (await response.json()) as PayURefundResponse;
  } finally {
    clearTimeout(timer);
  }

  const message = result.msg ?? "";
  const accepted = Number(result.status) === 1;
  const alreadyQueued = !accepted && /token/i.test(message) && /(exist|already|duplicate)/i.test(message);
  if (!accepted && !alreadyQueued) throw new Error(`PayU refused the refund: ${message || "no reason given"}`);
  console.log(`[payuRefunds] Refund ${args.refundId} for order ${args.orderId} (${args.amount}) queued at PayU: ${message}`);

  try {
    await db
      .insertInto("paymentRefunds")
      .values({
        orderId: args.orderId,
        gateway: "payu",
        gatewayEnv: PAYU_MODE === "production" ? "production" : "sandbox",
        refundId: args.refundId,
        gatewayRefundId: result.request_id != null ? String(result.request_id) : null,
        amount: args.amount.toFixed(2),
        status: "PENDING",
        statusDescription: message.slice(0, 300) || null,
        source: args.source,
        reason: args.reason?.slice(0, 500) ?? null,
        createdBy: args.createdBy ?? null,
      })
      .onConflict((oc) =>
        oc.column("refundId").doUpdateSet({
          status: "PENDING",
          statusDescription: message.slice(0, 300) || null,
          ...(result.request_id != null ? { gatewayRefundId: String(result.request_id) } : {}),
          updatedAt: new Date(),
        })
      )
      .execute();
  } catch (error) {
    console.error(`[payuRefunds] Refund ${args.refundId} started but could not be recorded:`, error);
  }
  return { refundStatus: "PENDING" };
}
