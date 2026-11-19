import { z } from "zod";
import superjson from "superjson";
import { AnalyticsRangeValues, AnalyticsRange, AnalyticsBucket } from "../../../helpers/teacherAnalyticsTime";
import type { AnalyticsSummaryKpis } from "../../teacher/analytics/summary_GET.schema";
import type { AnalyticsKindTotal, AnalyticsSalesPoint, AnalyticsTopCode } from "../../teacher/analytics/sales_GET.schema";

export const schema = z.object({
  teacherId: z.coerce.number().int().positive(),
  range: z.enum(AnalyticsRangeValues).default("30d"),
});

export type InputType = z.infer<typeof schema>;

export type TeacherInsightsWallet = {
  totalEarned: number;
  totalCampaignBonuses: number;
  totalWithdrawn: number;
  totalPendingWithdrawals: number;
  totalSponsored: number;
  totalPrizeDeductions: number;
  totalSubscriptionWalletPayments: number;
  availableBalance: number;
  lifetimeSales: number;
  withdrawalCount: number;
};

/**
 * What the teacher's own Analytics page shows for the same range (same
 * helpers, same numbers), plus lifetime wallet and audience figures.
 */
export type OutputType = {
  teacherId: number;
  range: AnalyticsRange;
  bucket: AnalyticsBucket;
  generatedAt: Date;
  trackingSince: Date | null;
  kpis: AnalyticsSummaryKpis;
  series: AnalyticsSalesPoint[];
  byKind: AnalyticsKindTotal[];
  coupons: { redemptions: number; discount: number; topCodes: AnalyticsTopCode[] };
  wallet: TeacherInsightsWallet;
  audience: { students: number; followers: number };
};

export const getAdminTeacherInsights = async (query: InputType, init?: RequestInit): Promise<OutputType> => {
  const params = new URLSearchParams({ teacherId: String(query.teacherId), range: query.range });
  const result = await fetch(`/_api/admin/teachers/insights?${params.toString()}`, {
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