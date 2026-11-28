import { postPaymentPayuRedirect } from "../endpoints/payment/payu/redirect_POST.schema";
import { startCashfreeCheckout, type CashfreeCheckoutSession } from "./cashfreeCheckout";

/** PayU's hosted checkout form for a live class order (built by helpers/liveGateway on the server). */
export type PayuLiveFields = {
  key: string;
  txnid: string;
  amount: string;
  productinfo: string;
  firstname: string;
  email: string;
  phone: string;
  surl: string;
  furl: string;
  hash: string;
  payuUrl: string;
  /** Set when this payment also registers a PayU autopay mandate (1:1 packages). */
  si?: string;
  si_details?: string;
  api_version?: string;
};

/**
 * Starts payment for a live class order in the browser: Cashfree as its popup over the page (the
 * page verifies on return), PayU by taking the whole tab to PayU's page; PayU's callback brings the
 * student back to the same page with ?order_id=...&gateway=payu.
 */
export async function startLivePayment(payment: { session: CashfreeCheckoutSession } | { payu: PayuLiveFields }): Promise<void> {
  if ("payu" in payment) {
    postPaymentPayuRedirect(payment.payu);
    return new Promise<void>(() => undefined);
  }
  await startCashfreeCheckout(payment.session);
}

/** True when the page was reached back from a live class checkout on either gateway. */
export const isLiveOrderReturn = (gateway: string | null) => gateway === "cashfree" || gateway === "payu";
