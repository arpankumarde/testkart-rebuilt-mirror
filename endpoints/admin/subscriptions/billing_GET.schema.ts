import { z } from "zod";
import superjson from "superjson";
import { SubscriptionStatus } from "../../../helpers/schema";

export const schema = z.object({});
export type InputType = z.infer<typeof schema>;

export type BillingLastPayment = {
  status: string;
  date: Date | null;
  amount: number;
  error: string | null;
};

/* One row per teacher who has ever been on a paid plan: their current (or latest) paid subscription. */
export type BillingRow = {
  subscriptionId: number;
  teacherId: number;
  teacherName: string;
  teacherEmail: string | null;
  planId: number;
  planName: string;
  planPrice: number;
  durationDays: number;
  chargeAmount: number;
  /* The stored status. An active row past its end date is still in the renewal job's 30-day retry window. */
  status: SubscriptionStatus;
  startDate: Date | null;
  endDate: Date | null;
  nextChargeDate: Date | null;
  autoRenew: boolean;
  paymentMethod: string | null;
  isAdminTrial: boolean;
  hasMandate: boolean;
  mandateStatus: string | null;
  mandateMaxAmount: number | null;
  preDebitSentAt: Date | null;
  chargePending: boolean;
  /* First IST day (yyyy-mm-dd) the monthly mandate allows its next debit; null without a live monthly mandate. */
  nextOpenDebitDay: string | null;
  /* That month's debit was used by a failed attempt rather than a payment. */
  monthUsedByFailure: boolean;
  promoDuration: string | null;
  promoDiscountAmount: number | null;
  promoCode: string | null;
  platformFeeOverride: number | null;
  adminNote: string | null;
  paidCount: number;
  paidTotal: number;
  lastPayment: BillingLastPayment | null;
};

export type OutputType = {
  rows: BillingRow[];
  paymentMode: string;
};

export const getAdminSubscriptionBilling = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/subscriptions/billing`, {
    method: "GET",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
