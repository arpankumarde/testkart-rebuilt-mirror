import { z } from "zod";
import superjson from "superjson";
import type { describeRecordedPlanRates } from "../../../helpers/adminPlanOverview";
import type { AgreementExpiryMode } from "../../../helpers/educationAgreementExpiry";
export const schema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  search: z.string().trim().max(100).default(""),
});
export type InputType = z.infer<typeof schema>;
export type RateOverviewRow = {
  teacherId: number; name: string; plan: string; endDate: Date | null;
  catalogVersion: number | null; rates: ReturnType<typeof describeRecordedPlanRates>; isTrial: boolean; trialNote: string | null;
  agreement: { marketplace: number | null; websiteApp: number | null; note: string; createdAt: Date;
    expiryMode: AgreementExpiryMode; expiresAt: Date | null; status: "active" | "expired"; websiteApproved: boolean; appApproved: boolean } | null;
};
export type OutputType = { rows: RateOverviewRow[]; hasNext: boolean };
export async function getAdminRateOverview(input: InputType, init?: RequestInit): Promise<OutputType> {
  const res = await fetch("/_api/admin/subscriptions/rate-overview?" + new URLSearchParams({ page: String(input.page), search: input.search }), init);
  const data = superjson.parse<OutputType & { error?: string }>(await res.text());
  if (!res.ok) throw new Error(data.error || "Could not load the fee overview.");
  return data;
}