import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  teacherId: z.number().int().positive(),
});
export type InputType = z.infer<typeof schema>;

export type BillingHistoryPayment = {
  id: number;
  date: Date | null;
  amount: number;
  status: string;
  planName: string;
  method: string | null;
  byAdmin: boolean;
  invoiceNumber: string | null;
  error: string | null;
};

export type BillingHistoryPeriod = {
  subscriptionId: number;
  planName: string;
  planPrice: number;
  status: string;
  paymentMethod: string | null;
  startDate: Date | null;
  endDate: Date | null;
};

export type OutputType = {
  payments: BillingHistoryPayment[];
  periods: BillingHistoryPeriod[];
};

export const getAdminSubscriptionBillingHistory = async (
  params: InputType,
  init?: RequestInit
): Promise<OutputType> => {
  const { teacherId } = schema.parse(params);
  const result = await fetch(`/_api/admin/subscriptions/billing-history?teacherId=${teacherId}`, {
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
