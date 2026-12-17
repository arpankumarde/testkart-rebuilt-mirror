import { agreementExpiryStatus, type AgreementExpiryMode } from "./educationAgreementExpiry";
/** Explicit positive allowlist for ordinary fixed-price educational products. */
export type FixedPriceEducationKind = "course" | "digital_product";
export function fixedPriceEducationKind(item: { courseId?: number | null; digitalProductId?: number | null; mockTestId?: number | null; bundleId?: number | null }): FixedPriceEducationKind | null {
  if (item.mockTestId != null || item.bundleId != null) return null;
  if (item.courseId != null && item.digitalProductId == null) return "course";
  if (item.digitalProductId != null && item.courseId == null) return "digital_product";
  return null;
}
export function eligibleMarketplaceAgreementRate(record: { marketplaceRate: string | null; expiryMode: string; expiresAt: Date | null; subscriptionId: number | null; createdAt?: Date } | undefined,
  currentSubscriptionId: number | null, now = new Date()): number | null {
  if (!record || record.marketplaceRate == null || !["none", "date", "subscription"].includes(record.expiryMode)) return null;
  if (record.createdAt && record.createdAt > now) return null;
  if (agreementExpiryStatus({ expiryMode: record.expiryMode as AgreementExpiryMode, expiresAt: record.expiresAt,
    subscriptionId: record.subscriptionId, currentSubscriptionId }, now) !== "active") return null;
  const rate = Number(record.marketplaceRate);
  return Number.isFinite(rate) && rate >= 0 && rate <= 100 ? rate : null;
}