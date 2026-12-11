/** Charge the teacher's actual platform fee on the current sale price, rounded to paise. */
export function sponsorshipPrice(price: number, discount: number | null, rate: number) {
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(rate) || rate < 0 || rate > 100) throw new Error("Invalid sponsorship pricing.");
  const discountPrice = discount !== null && Number.isFinite(discount) && discount > 0 && discount < price ? discount : null;
  const effectivePrice = discountPrice ?? price;
  const commissionAmount = Math.round(effectivePrice * rate) / 100;
  return { testPrice: price, discountPrice, platformFeePercentage: rate, commissionAmount, formula: `₹${effectivePrice.toFixed(2)} × ${rate}%` };
}
