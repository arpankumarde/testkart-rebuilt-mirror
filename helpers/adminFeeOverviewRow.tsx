import { describeRecordedPlanRates } from "./adminPlanOverview";
import type { RateOverviewRow } from "../endpoints/admin/subscriptions/rate-overview_GET.schema";
import { agreementExpiryStatus, type AgreementExpiryMode } from "./educationAgreementExpiry";

/** Raw SQL results are converted to camelCase by FlootCamelCasePlugin. */
export type FeeOverviewDbRow = {
  teacherId: number; name: string; plan: string; catalogVersion: number | null;
  endDate: Date | null; standard: string | null; accountOverride: string | null;
  subscriptionOverride: string | null; isTrial: boolean; agreementMarketplace: string | null;
  agreementWebsite: string | null; agreementNote: string | null; agreementDate: Date | null; trialNote: string | null;
  agreementExpiryMode: AgreementExpiryMode | null; agreementExpiresAt: Date | null;
  agreementSubscriptionId: number | null; currentPaidSubscriptionId: number | null;
  agreementWebsiteApproved: boolean | null; agreementAppApproved: boolean | null;
};
export function mapFeeOverviewRow(r: FeeOverviewDbRow): RateOverviewRow {
  const numeric = (v: string | null) => v == null ? null : Number(v);
  const expiryMode = r.agreementExpiryMode ?? "none";
  const expiresAt = r.agreementExpiresAt ?? null;
  return {
    teacherId: r.teacherId, name: r.name, plan: r.plan, catalogVersion: r.catalogVersion, endDate: r.endDate,
    isTrial: r.isTrial, trialNote: r.trialNote,
    agreement: r.agreementDate ? { marketplace: numeric(r.agreementMarketplace), websiteApp: numeric(r.agreementWebsite),
      note: r.agreementNote ?? "", createdAt: r.agreementDate, expiryMode, expiresAt,
      websiteApproved: !!r.agreementWebsiteApproved, appApproved: !!r.agreementAppApproved,
      status: agreementExpiryStatus({ expiryMode, expiresAt, subscriptionId: r.agreementSubscriptionId,
        currentSubscriptionId: r.currentPaidSubscriptionId }) } : null,
    rates: describeRecordedPlanRates({ name: r.plan, catalogVersion: r.catalogVersion, standard: numeric(r.standard),
      accountOverride: numeric(r.accountOverride), subscriptionOverride: numeric(r.subscriptionOverride), subscriptionIsTrial: !!r.isTrial }),
  };
}