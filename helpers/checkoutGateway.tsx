import { db } from "./db";
import { cashfreeGatewayEnv } from "./cashfree";
import { openCashfreeSession } from "./cashfreeOrders";
import { getOrderClientInfo } from "./orderClientInfo";
import type { CashfreeCheckoutSession } from "./cashfreeCheckout";

/*
 * Which gateway takes student one-time payments (cart, bundles, live tests, retries, pay links).
 * Admins pick it in Settings (platform_settings "checkout_gateway"); a missing or unknown value
 * means PayU, so switching back is one setting. Live classes are always Cashfree and teacher
 * plan subscriptions always PayU; neither reads this.
 *
 * App builds that predate Cashfree checkout build PayU's form themselves, so they keep PayU
 * until a build sends "X-Client-Gateways: cashfree". Web pages handle both.
 */

export type CheckoutGateway = "payu" | "cashfree";

export const CHECKOUT_GATEWAY_SETTING = "checkout_gateway";
export const CASHFREE_RETURN_PATH = "/_api/payment/cashfree/return";

export async function getConfiguredCheckoutGateway(): Promise<CheckoutGateway> {
  const row = await db
    .selectFrom("platformSettings")
    .select("settingValue")
    .where("settingKey", "=", CHECKOUT_GATEWAY_SETTING)
    .executeTakeFirst();
  return row?.settingValue === "cashfree" ? "cashfree" : "payu";
}

/** Whether the calling client can open a Cashfree checkout: every browser, and app builds that say so. */
export function clientSupportsCashfree(request: Request): boolean {
  const { clientSource } = getOrderClientInfo(request);
  if (clientSource !== "android_app" && clientSource !== "ios_app") return true;
  const declared = (request.headers.get("x-client-gateways") ?? "").toLowerCase();
  return declared.split(/[\s,]+/).includes("cashfree");
}

export async function checkoutGatewayFor(request: Request): Promise<CheckoutGateway> {
  const configured = await getConfiguredCheckoutGateway();
  return configured === "cashfree" && clientSupportsCashfree(request) ? "cashfree" : "payu";
}

/**
 * The order columns for a new pending order on the chosen gateway. Both gateways use the same
 * transaction id (testkart-..., live-test-<id>-...), which is also the Cashfree order id, so code
 * that reads the kind of order from the id prefix (retries, live test cleanup) works for both.
 */
export function pendingOrderGatewayColumns(gateway: CheckoutGateway, txnid: string) {
  if (gateway === "cashfree") {
    return { paymentMethod: "cashfree", paymentTransactionId: txnid, gatewayEnv: cashfreeGatewayEnv() as string | null };
  }
  return { paymentMethod: "payu", paymentTransactionId: txnid, gatewayEnv: null as string | null };
}

/**
 * Opens the Cashfree payment session for a just-committed pending order. Cashfree returns the
 * student to /_api/payment/cashfree/return, which settles the order and sends them on. If
 * Cashfree refuses, the order is marked failed and this throws.
 */
export function openCheckoutCashfreeSession(args: {
  orderId: number;
  cashfreeOrderId: string;
  amount: number;
  user: { id: number; displayName?: string | null; email?: string | null; mobileNumber?: string | null };
  note: string;
}): Promise<CashfreeCheckoutSession> {
  return openCashfreeSession({ ...args, returnPath: CASHFREE_RETURN_PATH });
}
