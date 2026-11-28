import { z } from "zod";
import { courseDiscountPrice, courseEffectivePrice } from "./coursePricing";

/*
 * Access plans: a test series, course, study note or bundle can be sold for a
 * period (e.g. 3 months Rs 200, 6 months Rs 300, No expiry Rs 500).
 *
 * The main plan is the item's own price fields plus its access_months column
 * (null = No expiry), so an item with no extra plans sells exactly as before
 * and clients that send no plan (the mobile app) buy the main plan, whose
 * price they show. Up to MAX_ACCESS_PLANS - 1 more plans live in access_plans.
 * Plan prices follow the course rule: a list price plus an optional discount
 * that only counts when it sits strictly between 0 and the list price.
 */

export const MAX_ACCESS_PLANS = 3;
export const MAX_ACCESS_MONTHS = 24;

export type AccessPlanKind = "mock_test" | "course" | "digital_product" | "course_bundle";

export type AccessPlan = {
  /** null for the main plan (the item's own price). */
  id: number | null;
  /** null = No expiry. */
  months: number | null;
  price: number;
  discountPrice: number | null;
};

export const accessMonthsSchema = z
  .number()
  .int()
  .min(1, "Pick at least 1 month")
  .max(MAX_ACCESS_MONTHS, `Plans can run up to ${MAX_ACCESS_MONTHS} months`)
  .nullable();

export const extraPlanInputSchema = z.object({
  months: accessMonthsSchema,
  price: z.number().positive("Enter a price above 0").max(1_000_000),
  discountPrice: z.number().positive().max(1_000_000).nullable(),
});

export type ExtraPlanInput = z.infer<typeof extraPlanInputSchema>;

export const accessPlanPrice = (plan: Pick<AccessPlan, "price" | "discountPrice">): number =>
  courseEffectivePrice(plan.price, plan.discountPrice);

export const accessPlanDiscount = (plan: Pick<AccessPlan, "price" | "discountPrice">): number | null =>
  courseDiscountPrice(plan.price, plan.discountPrice);

/** "No expiry", "1 month", "3 months", "1 year", "18 months", "2 years". */
export function accessLengthLabel(months: number | null | undefined): string {
  if (months === null || months === undefined) return "No expiry";
  if (months % 12 === 0) {
    const years = months / 12;
    return years === 1 ? "1 year" : `${years} years`;
  }
  return months === 1 ? "1 month" : `${months} months`;
}

/** Shorter form for tight spots: "No expiry", "3 mo", "1 yr". */
export function accessLengthShort(months: number | null | undefined): string {
  if (months === null || months === undefined) return "No expiry";
  if (months % 12 === 0) return `${months / 12} yr`;
  return `${months} mo`;
}

/** Calendar months, clamped to the last day of a shorter month (31 Jan + 1 month = 28/29 Feb). */
export function addAccessMonths(from: Date, months: number): Date {
  const result = new Date(from.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

/** "4 Dec 2026" in IST. */
export function formatAccessDate(value: Date | string): string {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export const isAccessActive = (expiresAt: Date | string | null | undefined, now: Date = new Date()): boolean =>
  expiresAt === null || expiresAt === undefined || new Date(expiresAt).getTime() > now.getTime();

/** Shortest first, No expiry last. */
export function sortAccessPlans<T extends { months: number | null }>(plans: T[]): T[] {
  return [...plans].sort((a, b) => (a.months ?? Infinity) - (b.months ?? Infinity));
}

/** What a student's access to one item looks like. */
export type AccessState = {
  /** Has a row, active or not. */
  owned: boolean;
  /** Can open the content now. */
  active: boolean;
  /** null = No expiry (or not owned). */
  expiresAt: Date | null;
  /** Owned for good: nothing to renew. */
  lifetime: boolean;
};

export const NO_ACCESS: AccessState = { owned: false, active: false, expiresAt: null, lifetime: false };

export function accessStateFromRow(row: { accessExpiresAt: Date | string | null } | null | undefined, now: Date = new Date()): AccessState {
  if (!row) return NO_ACCESS;
  const expiresAt = row.accessExpiresAt === null ? null : new Date(row.accessExpiresAt);
  return { owned: true, active: isAccessActive(expiresAt, now), expiresAt, lifetime: expiresAt === null };
}
