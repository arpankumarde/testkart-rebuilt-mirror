import { db } from "./db";
import type { Transaction, Kysely } from "kysely";
import type { DB } from "./schema";
import { getEducationAgreementSubscription } from "./getEducationAgreementSubscription";
import { eligibleMarketplaceAgreementRate } from "./fixedPriceEducationFeeScope";
import { agreementExpiryStatus, type AgreementExpiryMode } from "./educationAgreementExpiry";

export type EducationFeeAgreementView = {
  marketplaceRate: number | null; websiteAppRate: number | null; applicableMarketplaceRate: number | null;
  createdAt: Date; expiresAt: Date | null; expiryMode: AgreementExpiryMode; status: "active" | "expired";
  websiteApproved: boolean; appApproved: boolean;
};
/** Latest agreement recorded by the current instant, with no retroactive selection. No private note. */
export async function getEducationFeeAgreementView(teacherId: number,
  query: Transaction<DB> | Kysely<DB> = db, now = new Date()): Promise<EducationFeeAgreementView | null> {
  const row = await query.selectFrom("teacherEducationFeeAgreements")
    .select(["marketplaceRate", "websiteAppRate", "expiryMode", "expiresAt", "subscriptionId", "createdAt", "websiteApproved", "appApproved"])
    .where("teacherId", "=", teacherId).where("createdAt", "<=", now).orderBy("id", "desc").executeTakeFirst();
  if (!row || (row.marketplaceRate == null && row.websiteAppRate == null && !row.websiteApproved && !row.appApproved)) return null;
  const currentTerm = row.expiryMode === "subscription" ? await getEducationAgreementSubscription(teacherId, query) : null;
  const expiryMode = row.expiryMode as AgreementExpiryMode;
  const currentSubscriptionId = currentTerm?.id ?? null;
  return {
    marketplaceRate: row.marketplaceRate == null ? null : Number(row.marketplaceRate),
    websiteAppRate: row.websiteAppRate == null ? null : Number(row.websiteAppRate),
    applicableMarketplaceRate: eligibleMarketplaceAgreementRate(row, currentSubscriptionId, now),
    createdAt: row.createdAt, expiresAt: row.expiresAt, expiryMode, websiteApproved: row.websiteApproved, appApproved: row.appApproved,
    status: agreementExpiryStatus({ expiryMode, expiresAt: row.expiresAt, subscriptionId: row.subscriptionId, currentSubscriptionId }, now),
  };
}