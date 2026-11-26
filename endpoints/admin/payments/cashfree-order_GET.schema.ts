import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  orderId: z.coerce.number().int().positive(),
});

export type InputType = z.infer<typeof schema>;

export type CashfreeOrderEvent = {
  eventType: string;
  eventStatus: string | null;
  amount: number;
  fee: number;
  settlementAmount: number | null;
  paymentGroup: string | null;
  cfPaymentId: string | null;
  eventTime: Date | null;
  settlementUtr: string | null;
  settlementDate: Date | null;
};

export type CashfreeOrderRefund = {
  refundId: string;
  amount: number;
  status: string;
  statusDescription: string | null;
  source: string;
  createdBy: string | null;
  createdAt: Date;
  processedAt: Date | null;
};

export type CashfreeOrderDispute = {
  gatewayDisputeId: string;
  disputeType: string | null;
  status: string | null;
  amount: number | null;
  reason: string | null;
  respondBy: Date | null;
  createdAt: Date;
};

export type CashfreeOrderWebhook = {
  eventType: string | null;
  outcome: string | null;
  signatureOk: boolean;
  receivedAt: Date;
};

export type OutputType = {
  events: CashfreeOrderEvent[];
  refunds: CashfreeOrderRefund[];
  disputes: CashfreeOrderDispute[];
  webhooks: CashfreeOrderWebhook[];
};

export const getCashfreeOrder = async (params: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/payments/cashfree-order?orderId=${params.orderId}`, { method: "GET", ...init });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
