import { createHmac, timingSafeEqual } from "crypto";
import type { CashfreeMode } from "./cashfreeCheckout";

/** One version for orders and subscriptions. Webhook versions are set to match in the Cashfree dashboard. */
const CASHFREE_API_VERSION = "2026-01-01";

export type CashfreeConfig = {
  appId: string;
  secretKey: string;
  mode: CashfreeMode;
  baseUrl: string;
};

/**
 * CASHFREE_APP_ID and CASHFREE_SECRET_KEY are required. CASHFREE_ENV is "sandbox" or
 * "production"; anything else (including unset) means sandbox, so the live gateway is
 * only ever used when it is set to "production" on purpose.
 */
export function getCashfreeConfig(): CashfreeConfig {
  const appId = process.env.CASHFREE_APP_ID;
  const secretKey = process.env.CASHFREE_SECRET_KEY;
  if (!appId || !secretKey) {
    throw new Error("Cashfree is not configured. Set CASHFREE_APP_ID and CASHFREE_SECRET_KEY.");
  }
  const mode: CashfreeMode = process.env.CASHFREE_ENV === "production" ? "production" : "sandbox";
  const baseUrl = mode === "production" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg";
  return { appId, secretKey, mode, baseUrl };
}

export type CashfreeOrderStatus = "ACTIVE" | "PAID" | "EXPIRED" | "TERMINATED" | "TERMINATION_REQUESTED" | string;

export type CashfreeOrder = {
  cf_order_id: string | number;
  order_id: string;
  order_amount: number;
  order_currency: string;
  order_status: CashfreeOrderStatus;
  payment_session_id?: string;
};

export type CashfreePayment = {
  cf_payment_id: string | number;
  payment_status: "SUCCESS" | "FAILED" | "PENDING" | "NOT_ATTEMPTED" | "USER_DROPPED" | "CANCELLED" | "VOID" | string;
  payment_amount: number;
  payment_group?: string;
  payment_time?: string;
  payment_message?: string;
  error_details?: {
    error_code?: string;
    error_description?: string;
    error_reason?: string;
  } | null;
};

/**
 * Describes the configured credentials for a rejected call without revealing them: which gateway
 * is called, how CASHFREE_ENV reads, and whether the App ID and Secret Key look like test or live
 * keys (Cashfree prefixes test App IDs with TEST and secrets with cfsk_ma_test_ / cfsk_ma_prod_).
 */
function describeCashfreeSetup(config: CashfreeConfig): string {
  const rawEnv = process.env.CASHFREE_ENV;
  const envState =
    rawEnv === undefined || rawEnv === ""
      ? "unset"
      : rawEnv === "production" || rawEnv === "sandbox"
        ? rawEnv
        : rawEnv.trim().toLowerCase() === "production"
          ? "near-production (case or spaces differ, treated as sandbox)"
          : "unrecognised (treated as sandbox)";
  const appIdKind = config.appId.trim().toUpperCase().startsWith("TEST") ? "test" : "live";
  const secret = config.secretKey.trim();
  const secretKind = secret.startsWith("cfsk_ma_test_") ? "test" : secret.startsWith("cfsk_ma_prod_") ? "live" : "unknown format";
  const spaces = (v: string) => (v !== v.trim() ? "yes" : "no");
  return [
    `mode=${config.mode}`,
    `host=${new URL(config.baseUrl).host}`,
    `CASHFREE_ENV=${envState}`,
    `appId=${appIdKind} (length ${config.appId.length}, edge spaces ${spaces(config.appId)})`,
    `secret=${secretKind} (length ${config.secretKey.length}, edge spaces ${spaces(config.secretKey)})`,
  ].join(", ");
}

export async function cashfreeRequest<T>(config: CashfreeConfig, method: "GET" | "POST" | "PATCH", path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${config.baseUrl}${path}`, {
    method,
    headers: {
      "x-client-id": config.appId,
      "x-client-secret": config.secretKey,
      "x-api-version": CASHFREE_API_VERSION,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const message =
      parsed && typeof parsed === "object" && "message" in parsed && typeof (parsed as { message: unknown }).message === "string"
        ? (parsed as { message: string }).message
        : `Cashfree request failed with status ${response.status}`;
    console.error(`[Cashfree] ${method} ${path} failed (${response.status}): ${message}`);
    if (response.status === 401) {
      console.error(`[Cashfree] credential check: ${describeCashfreeSetup(config)}`);
    }
    throw new Error(message);
  }
  return parsed as T;
}

export type CreateCashfreeOrderInput = {
  cashfreeOrderId: string;
  amount: number;
  customerId: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  returnUrl: string;
  notifyUrl: string;
  note: string;
};

export async function createCashfreeOrder(input: CreateCashfreeOrderInput): Promise<{ paymentSessionId: string; mode: CashfreeMode }> {
  const config = getCashfreeConfig();
  const order = await cashfreeRequest<CashfreeOrder>(config, "POST", "/orders", {
    order_id: input.cashfreeOrderId,
    order_amount: Number(input.amount.toFixed(2)),
    order_currency: "INR",
    order_note: input.note.slice(0, 200),
    customer_details: {
      customer_id: `user_${input.customerId}`,
      customer_name: input.customerName.slice(0, 100),
      customer_email: input.customerEmail,
      customer_phone: input.customerPhone,
    },
    order_meta: {
      return_url: input.returnUrl,
      notify_url: input.notifyUrl,
    },
  });
  if (!order?.payment_session_id) {
    throw new Error("Cashfree did not return a payment session.");
  }
  return { paymentSessionId: order.payment_session_id, mode: config.mode };
}

export async function fetchCashfreeOrder(cashfreeOrderId: string): Promise<CashfreeOrder> {
  const config = getCashfreeConfig();
  return cashfreeRequest<CashfreeOrder>(config, "GET", `/orders/${encodeURIComponent(cashfreeOrderId)}`);
}

/**
 * Stops an unpaid Cashfree order so its checkout can no longer be paid. Returns false when Cashfree
 * refuses because the order is already paid (or otherwise final); the caller then settles it instead.
 */
export async function terminateCashfreeOrder(cashfreeOrderId: string): Promise<boolean> {
  const config = getCashfreeConfig();
  try {
    await cashfreeRequest<CashfreeOrder>(config, "PATCH", `/orders/${encodeURIComponent(cashfreeOrderId)}`, {
      order_status: "TERMINATED",
    });
    return true;
  } catch (error) {
    console.error(`[Cashfree] could not terminate ${cashfreeOrderId}:`, error);
    return false;
  }
}

/** The gateway mode a new Cashfree order is created in, stored on orders.gateway_env. */
export const cashfreeGatewayEnv = (): "sandbox" | "production" => getCashfreeConfig().mode;

export async function fetchCashfreePayments(cashfreeOrderId: string): Promise<CashfreePayment[]> {
  const config = getCashfreeConfig();
  const payments = await cashfreeRequest<CashfreePayment[] | null>(
    config,
    "GET",
    `/orders/${encodeURIComponent(cashfreeOrderId)}/payments`
  );
  return Array.isArray(payments) ? payments : [];
}

export type CashfreeRefund = {
  cf_refund_id?: string | number;
  refund_id: string;
  refund_amount: number;
  refund_status: "SUCCESS" | "PENDING" | "CANCELLED" | "ONHOLD" | string;
  status_description?: string;
};

/** Starts a refund on a paid order. refundId is ours and makes a repeat call return the same refund. */
export async function createCashfreeRefund(args: {
  cashfreeOrderId: string;
  refundId: string;
  amount: number;
  note: string;
}): Promise<CashfreeRefund> {
  const config = getCashfreeConfig();
  return cashfreeRequest<CashfreeRefund>(config, "POST", `/orders/${encodeURIComponent(args.cashfreeOrderId)}/refunds`, {
    refund_amount: Number(args.amount.toFixed(2)),
    refund_id: args.refundId,
    refund_note: args.note.slice(0, 100),
    refund_speed: "STANDARD",
  });
}

export async function fetchCashfreeRefund(cashfreeOrderId: string, refundId: string): Promise<CashfreeRefund> {
  const config = getCashfreeConfig();
  return cashfreeRequest<CashfreeRefund>(
    config,
    "GET",
    `/orders/${encodeURIComponent(cashfreeOrderId)}/refunds/${encodeURIComponent(refundId)}`
  );
}

/** Cashfree signs "<timestamp><raw body>" with the secret key, base64 encoded. */
export function isValidCashfreeWebhookSignature(rawBody: string, timestamp: string | null, signature: string | null): boolean {
  if (!timestamp || !signature) return false;
  const { secretKey } = getCashfreeConfig();
  const expected = createHmac("sha256", secretKey).update(timestamp + rawBody).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

const PAYMENT_GROUP_TO_MODE: Record<string, string> = {
  upi: "UPI",
  upi_ppi: "UPI",
  upi_ppi_offline: "UPI",
  upi_credit_card: "UPI",
  sbc_upi: "UPI",
  sbc_credit_card: "CC",
  sbc_debit_card: "DC",
  credit_card: "CC",
  debit_card: "DC",
  net_banking: "NB",
  wallet: "WALLET",
  paylater: "PAYLATER",
  pay_later: "PAYLATER",
  cardless_emi: "CLW",
  emi: "EMI",
  credit_card_emi: "EMI",
  debit_card_emi: "EMI",
};

type Page<T> = { cursor?: string | null; limit?: number; data?: T[] | null };

/** One row of POST /recon: every money movement (payment, refund, dispute, chargeback, adjustment) with its settlement. */
export type CashfreeReconRow = {
  event_details?: {
    event_id?: string | number;
    event_type?: string;
    event_status?: string;
    sale_type?: string;
    event_amount?: number | string | null;
    event_settlement_amount?: number | string | null;
    event_service_charge?: number | string | null;
    event_service_tax?: number | string | null;
    event_time?: string | null;
    event_remarks?: string | null;
  };
  order_details?: { order_id?: string | null; order_amount?: number | string | null };
  payment_details?: {
    cf_payment_id?: string | number | null;
    payment_group?: string | null;
    payment_amount?: number | string | null;
    payment_service_charge?: number | string | null;
    payment_service_tax?: number | string | null;
  };
  settlement_details?: {
    cf_settlement_id?: string | number | null;
    utr?: string | null;
    settlement_utr?: string | null;
    settlement_date?: string | null;
  };
  /** Documented as an object, returned as an array (empty on the refunds seen so far). */
  refund_details?: { refund_id?: string | null } | { refund_id?: string | null }[] | null;
};

export type CashfreeSettlement = {
  cf_settlement_id?: string | number;
  status?: string;
  settlement_utr?: string | null;
  payment_from?: string | null;
  payment_till?: string | null;
  settlement_initiated_on?: string | null;
  settlement_processed_on?: string | null;
  payment_amount?: number | string | null;
  pg_service_charge?: number | string | null;
  pg_service_tax?: number | string | null;
  adjustment?: number | string | null;
  amount_settled?: number | string | null;
};

const PAGE_LIMIT = 1000;
const MAX_PAGES = 20;

async function fetchAllPages<T>(path: string, filters: Record<string, unknown>): Promise<T[]> {
  const config = getCashfreeConfig();
  const rows: T[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res: Page<T> = await cashfreeRequest<Page<T>>(config, "POST", path, { pagination: { limit: PAGE_LIMIT, cursor }, filters });
    rows.push(...(res?.data ?? []));
    cursor = res?.cursor ?? null;
    if (!cursor || !res?.data?.length) break;
  }
  return rows;
}

/** Cashfree's recon filters take ISO 8601 without milliseconds, e.g. 2026-12-01T00:00:00Z. */
const reconDate = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");

/** Every money movement Cashfree recorded between the two times. */
export const fetchCashfreeRecon = (start: Date, end: Date) =>
  fetchAllPages<CashfreeReconRow>("/recon", { start_date: reconDate(start), end_date: reconDate(end) });

/** Settlements (payouts to our bank account) between the two times. */
export const fetchCashfreeSettlements = (start: Date, end: Date) =>
  fetchAllPages<CashfreeSettlement>("/settlements", { start_date: reconDate(start), end_date: reconDate(end) });

/** Maps Cashfree's payment group onto the mode codes the orders table already uses. */
export function cashfreeModeCode(paymentGroup: string | null | undefined): string | null {
  if (!paymentGroup) return null;
  return PAYMENT_GROUP_TO_MODE[paymentGroup.trim().toLowerCase()] ?? null;
}
