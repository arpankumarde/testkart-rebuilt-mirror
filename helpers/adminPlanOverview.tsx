import { DEFAULT_TEACHER_PLATFORM_FEE } from "./teacherPlatformFeeDefault";
import { YEARLY_CATALOGUE } from "./yearlyTeacherCatalogue";

/** For displaying recorded plan terms in the admin console, not for checkout. */
export function describeRecordedPlanRates(input: {
  name: string; catalogVersion: number | null; standard: number | null;
  accountOverride: number | null; subscriptionOverride: number | null;
  subscriptionIsTrial: boolean;
}) {
  const standard = input.standard ?? DEFAULT_TEACHER_PLATFORM_FEE;
  const source = input.accountOverride !== null ? "Account agreement" :
    input.subscriptionOverride !== null ? (input.subscriptionIsTrial ? "Trial agreement" : "Subscription agreement") : "Standard";
  const branded = input.catalogVersion === 2
    ? YEARLY_CATALOGUE.find(p => p.tier.toLowerCase() === input.name.toLowerCase())?.brandedFee ?? null
    : null;
  return { standard, effective: input.accountOverride ?? input.subscriptionOverride ?? standard,
    source, brandedCatalogueRate: branded };
}