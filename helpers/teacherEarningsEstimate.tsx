const round2 = (n: number) => Math.round(n * 100) / 100;

export type TeacherEarningsEstimate = {
  /** The price a student pays: the discounted price when it is a real discount, else the original. */
  sellingPrice: number;
  platformFee: number;
  teacherEarnings: number;
};

/**
 * What a teacher keeps from one sale at the given prices. Mirrors the sale rule in
 * teacherEarningsSql: (price paid) x (1 - platform fee / 100). Returns null while there is
 * no usable price to estimate from.
 */
export function estimateTeacherEarnings(
  price: number | null | undefined,
  discountPrice: number | null | undefined,
  platformFeePercentage: number
): TeacherEarningsEstimate | null {
  if (price == null || !Number.isFinite(price) || price <= 0) return null;
  if (!Number.isFinite(platformFeePercentage) || platformFeePercentage < 0 || platformFeePercentage > 100) return null;

  const hasDiscount =
    discountPrice != null && Number.isFinite(discountPrice) && discountPrice > 0 && discountPrice < price;
  const sellingPrice = hasDiscount ? (discountPrice as number) : price;
  const platformFee = round2((sellingPrice * platformFeePercentage) / 100);

  return {
    sellingPrice,
    platformFee,
    teacherEarnings: round2(sellingPrice - platformFee),
  };
}
