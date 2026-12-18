/*
 * Test series pricing on save. Same rule as courses and study notes: a discount
 * is either empty or strictly between 0 and the list price. Any other stored
 * value makes listings, the details page and checkout disagree on the price.
 */

type StoredAmount = number | string | null | undefined;

/**
 * The discount a save leaves on the series. An omitted one keeps the stored
 * value, and a free series never keeps one.
 */
export function nextSeriesDiscount(
  price: number,
  requested: number | null | undefined,
  stored: StoredAmount
): number | null {
  if (price === 0 && !requested) return null;
  if (requested !== undefined) return requested;
  return stored === null || stored === undefined ? null : Number(stored);
}

/** Why a discount cannot go with this price, or null when it is fine. */
export function seriesDiscountError(price: number, discountPrice: number | null | undefined): string | null {
  if (discountPrice === null || discountPrice === undefined) return null;
  if (price === 0) return discountPrice === 0 ? null : "A free test series cannot have a discounted price.";
  if (!(discountPrice > 0)) return "Discounted price must be more than 0. Leave it empty for no discount.";
  if (discountPrice >= price) return "Discounted price must be less than the price.";
  return null;
}