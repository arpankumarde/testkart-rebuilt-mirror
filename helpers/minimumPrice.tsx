import { courseEffectivePrice } from "./coursePricing";

/*
 * Lowest selling price of a paid item. Free (0) is always allowed. Prices saved
 * before these floors existed stay as they are until the teacher changes them.
 */
export const MIN_PRICE = {
  studyNote: 49,
  test: 49,
  course: 149,
  bundle: 49,
  courseBundle: 149,
} as const;

export type MinPriceKind = keyof typeof MIN_PRICE;

const NOUN: Record<MinPriceKind, string> = {
  studyNote: "study note",
  test: "test",
  course: "course",
  bundle: "bundle",
  courseBundle: "bundle with a course",
};

type Amount = number | string | null | undefined;

export type StoredPrice = { price: Amount; discountPrice?: Amount; kind?: MinPriceKind };

export const bundleMinKind = (courseCount: number): MinPriceKind => (courseCount > 0 ? "courseBundle" : "bundle");

export const minPriceHint = (kind: MinPriceKind): string =>
  `Paid: ₹${MIN_PRICE[kind]} or more. Enter 0 for free.`;

/**
 * Why a price is too low, or null when it is fine. The floor applies to what the
 * student pays, so a discounted price counts. Pass the stored price when editing.
 */
export function minimumPriceError(
  kind: MinPriceKind,
  next: { price: Amount; discountPrice?: Amount },
  stored?: StoredPrice
): string | null {
  const min = MIN_PRICE[kind];
  const amount = courseEffectivePrice(next.price, next.discountPrice);
  if (amount <= 0 || amount >= min) return null;
  const unchanged =
    stored !== undefined &&
    courseEffectivePrice(stored.price, stored.discountPrice) === amount &&
    MIN_PRICE[stored.kind ?? kind] >= min;
  if (unchanged) return null;
  return `A paid ${NOUN[kind]} must sell for at least ₹${min}. Raise the price or make it free.`;
}

/** A paid study note must let students read at least 1 page before buying. */
export const lacksRequiredPreview = (
  price: Amount,
  files: { previewEnabled?: boolean; previewPages?: number | null }[]
): boolean => Number(price) > 0 && !files.some((f) => f.previewEnabled && (f.previewPages ?? 0) >= 1);

export const PREVIEW_REQUIRED_MESSAGE = "A paid study note needs a free preview of at least 1 page.";