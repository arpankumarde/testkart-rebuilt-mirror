import { db } from "./db";
import { cashfreeGatewayEnv } from "./cashfree";
import { openCashfreeSession } from "./cashfreeOrders";
import { getOrderClientInfo } from "./orderClientInfo";
import type { CashfreeCheckoutSession } from "./cashfreeCheckout";

/*
 * Which gateway takes student one-time payments (cart, bundles, live tests, retries, pay links),
 * set separately for the website and the mobile app in admin Settings (platform_settings
 * "checkout_gateway_web" and "checkout_gateway_app"). A missing or unknown value means PayU, so
 * switching back is one setting. Live classes have their own setting (helpers/liveGateway) and
 * teacher plan subscriptions are always PayU; neither reads this.
 *
 * The app is recognised by its X-Client-Platform header (helpers/orderClientInfo), which it also
 * sends from the WebViews that load server checkout pages. App builds that predate Cashfree
 * checkout build PayU's form themselves, so they keep PayU until a build sends
 * "X-Client-Gateways: cashfree".
 */

export type CheckoutGateway = "payu" | "cashfree";
export type CheckoutPlatform = "web" | "app";

export const CHECKOUT_GATEWAY_SETTINGS: Record<CheckoutPlatform, string> = {
  web: "checkout_gateway_web",
  app: "checkout_gateway_app",
};
export const CASHFREE_RETURN_PATH = "/_api/payment/cashfree/return";

const asGateway = (value: string | null | undefined): CheckoutGateway => (value === "cashfree" ? "cashfree" : "payu");

export async function getConfiguredCheckoutGateways(): Promise<Record<CheckoutPlatform, CheckoutGateway>> {
  const rows = await db
    .selectFrom("platformSettings")
    .select(["settingKey", "settingValue"])
    .where("settingKey", "in", [CHECKOUT_GATEWAY_SETTINGS.web, CHECKOUT_GATEWAY_SETTINGS.app])
    .execute();
  const valueOf = (key: string) => rows.find((r) => r.settingKey === key)?.settingValue;
  return { web: asGateway(valueOf(CHECKOUT_GATEWAY_SETTINGS.web)), app: asGateway(valueOf(CHECKOUT_GATEWAY_SETTINGS.app)) };
}

export function checkoutPlatformOf(request: Request): CheckoutPlatform {
  const { clientSource } = getOrderClientInfo(request);
  return clientSource === "android_app" || clientSource === "ios_app" ? "app" : "web";
}

/** Whether the calling client can open a Cashfree checkout: every browser, and app builds that say so. */
export function clientSupportsCashfree(request: Request): boolean {
  if (checkoutPlatformOf(request) === "web") return true;
  const declared = (request.headers.get("x-client-gateways") ?? "").toLowerCase();
  return declared.split(/[\s,]+/).includes("cashfree");
}

export async function checkoutGatewayFor(request: Request): Promise<CheckoutGateway> {
  const configured = (await getConfiguredCheckoutGateways())[checkoutPlatformOf(request)];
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
 * Opens the Cashfree payment session for a just-committed pending order. Whether it ran as the
 * web popup or a whole page in the app, the student ends on /_api/payment/cashfree/return, which
 * settles the order and sends them on. If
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
