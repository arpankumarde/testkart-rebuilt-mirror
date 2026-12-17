/** Dates for administrative education-content agreement records, not live fee calculations. */
export type AgreementExpiryMode = "none" | "date" | "subscription";
export type AgreementSubscription = { id: number; name: string; endDate: Date };
export function istCalendarDate(value: Date): string {
  return new Date(value.getTime() + 330 * 60000).toISOString().slice(0, 10);
}
/** A chosen calendar day is inclusive in India; expiry is exclusive at the following midnight. */
export function endOfAgreementDay(date: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const start = new Date(date + "T00:00:00+05:30");
  if (!Number.isFinite(start.getTime()) || istCalendarDate(start) !== date) return null;
  return new Date(start.getTime() + 86400000);
}
export function agreementExpiryStatus(input: { expiryMode: AgreementExpiryMode; expiresAt: Date | null;
  subscriptionId: number | null; currentSubscriptionId: number | null }, now = new Date()): "active" | "expired" {
  if (input.expiryMode === "none") return "active";
  if (!input.expiresAt || input.expiresAt <= now) return "expired";
  if (input.expiryMode === "subscription" && input.subscriptionId !== input.currentSubscriptionId) return "expired";
  return "active";
}