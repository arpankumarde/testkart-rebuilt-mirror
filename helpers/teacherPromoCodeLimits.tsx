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
