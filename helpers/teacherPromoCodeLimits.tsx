export const TEACHER_MAX_PERCENT_DISCOUNT = 80;

export const TEACHER_PERCENT_CAP_MESSAGE = `Percentage discount cannot exceed ${TEACHER_MAX_PERCENT_DISCOUNT}%`;

type DiscountTerms = { discountType: string; discountValue: number | string };

/**
 * Teacher percentage codes are capped at 80%. Codes saved above the cap before
 * it existed keep their discount: an edit may leave it unchanged, but any new
 * percentage must be within the cap.
 */
export function isTeacherDiscountAllowed(next: DiscountTerms, saved?: DiscountTerms | null): boolean {
  const value = Number(next.discountValue);
  if (next.discountType !== "percentage" || value <= TEACHER_MAX_PERCENT_DISCOUNT) return true;
  return !!saved && saved.discountType === "percentage" && Number(saved.discountValue) === value;
}

export const TEACHER_PROMO_MAX_MONTHS = 6;

export const TEACHER_PROMO_END_REQUIRED_MESSAGE = `Pick an end date, up to ${TEACHER_PROMO_MAX_MONTHS} months ahead`;

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const istDate = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

/**
 * The latest end a teacher code may have: the end of the IST day six months
 * after it starts, or six months from now for a code that has already started.
 */
export function latestTeacherPromoEnd(validFrom?: Date | null, now: Date = new Date()): Date {
  const base = Math.max(validFrom?.getTime() ?? 0, now.getTime());
  const ist = new Date(base + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + TEACHER_PROMO_MAX_MONTHS;
  const lastDayOfMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(ist.getUTCDate(), lastDayOfMonth);
  return new Date(Date.UTC(year, month, day, 23, 59, 59, 999) - IST_OFFSET_MS);
}

export const formatTeacherPromoEnd = (date: Date) => istDate.format(date);

/**
 * Why a teacher code cannot have this end date, or null when it can. Every code
 * needs one, within six months. A later end saved before the limit existed may
 * stay as it is, but cannot be moved to another date past the limit.
 */
export function teacherPromoEndRefusal(
  next: { validFrom?: Date | null; validUntil?: Date | null },
  saved?: { validUntil: Date | null } | null,
  now: Date = new Date()
): string | null {
  if (!next.validUntil) return TEACHER_PROMO_END_REQUIRED_MESSAGE;
  if (saved?.validUntil && saved.validUntil.getTime() === next.validUntil.getTime()) return null;
  const latest = latestTeacherPromoEnd(next.validFrom, now);
  if (next.validUntil <= latest) return null;
  return `Promo codes can run for up to ${TEACHER_PROMO_MAX_MONTHS} months. Pick an end date on or before ${formatTeacherPromoEnd(latest)}.`;
}
