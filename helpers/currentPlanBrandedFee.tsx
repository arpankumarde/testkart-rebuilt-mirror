import { yearlyPlan } from "./yearlyTeacherCatalogue";

/** Presentation only. The fee charged on website sales comes from ownWebsiteFee. */
export function currentPlanBrandedFee(input: {
  businessActive: boolean;
  websiteState?: string | null;
  agreement?: { status: string; websiteAppRate: number | null } | null;
}): { rate: number | null; label: string } | null {
  if (!input.businessActive && input.websiteState !== "live") return null;
  if (input.agreement?.status === "active" && input.agreement.websiteAppRate != null) {
    return { rate: input.agreement.websiteAppRate, label: "Recorded rate" };
  }
  if (input.businessActive) return { rate: yearlyPlan("Business")?.brandedFee ?? null, label: "Plan rate" };
  return { rate: null, label: "Not recorded" };
}