/**
 * A bundle bought next to other items is stored as one order item per thing inside it. This puts
 * those rows back together: one entry per bundle, at its first row, with the bundle's full price.
 */
export function groupBundleRows<T extends { itemBundleId: number | null; priceAtPurchase: string | number }>(
  rows: T[]
): { row: T; price: number }[] {
  const entries: { row: T; price: number }[] = [];
  for (const row of rows) {
    const price = Number(row.priceAtPurchase);
    const known = row.itemBundleId !== null ? entries.find((e) => e.row.itemBundleId === row.itemBundleId) : undefined;
    if (known) known.price = Math.round((known.price + price) * 100) / 100;
    else entries.push({ row, price });
  }
  return entries;
}