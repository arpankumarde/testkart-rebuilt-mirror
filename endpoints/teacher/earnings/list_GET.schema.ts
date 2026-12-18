import { z } from "zod";
import superjson from "superjson";
import type { OrderSite } from "../../../helpers/orderAttribution";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type TransactionType = "sale" | "withdrawal" | "sponsored" | "prize_deduction" | "subscription" | "campaign_bonus";

export type EarningTransaction = {
  transactionDate: Date | null;
  testTitle: string;
  studentName: string;
  grossAmount: number;
  releaseAt?: Date | null;
  /** Student paid after discounts, independent of teacher-funded or platform-funded earnings. */
  isPaidSale?: boolean;
  platformFeePercentage: number;
  amountEarned: number;
  transactionType: TransactionType;
  /** Set on sales that have an order; live class sales do not carry it. */
  soldOn?: OrderSite;
  isLiveTest?: boolean;
  liveTestEnded?: boolean;
  couponCode?: string;
  couponDiscount?: number;
  // A refunded sale stays listed with amountEarned 0.
  isRefunded?: boolean;
  refundedAt?: Date | null;
  refundReason?: string | null;
};

export type OutputType = EarningTransaction[];

export const getTeacherEarningsList = async (
  init?: RequestInit
): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/earnings/list`, {
    method: "GET",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(
      await result.text()
    );
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};