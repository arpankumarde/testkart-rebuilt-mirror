/** Splits whole paise by weight. Shares are never negative and always add up to the total. */
function splitPaise(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  let seen = 0;
  let given = 0;
  return weights.map((weight) => {
    seen += weight;
    const upTo = Math.round((total * seen) / sum);
    const share = upTo - given;
    given = upTo;
    return share;
  });
}

/**
 * Shares a bundle's price and discount (rupees) over its items by what each sells for on its own,
 * equally when every item is free. Both columns add up to the paisa and no item's discount is
 * above its price, which the commission and invoice functions in the database check.
 */
export function splitBundlePrice(price: number, discount: number, weights: number[]): { price: number; discount: number }[] {
  if (weights.length === 0) return [];
  const live = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const prices = splitPaise(Math.round(price * 100), live.some((w) => w > 0) ? live : live.map(() => 1));
  const discounts = prices.some((p) => p > 0)
    ? splitPaise(Math.min(Math.round(discount * 100), Math.round(price * 100)), prices)
    : prices.map(() => 0);
  return prices.map((p, i) => ({ price: p / 100, discount: discounts[i] / 100 }));
}