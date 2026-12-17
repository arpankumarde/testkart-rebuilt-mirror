type TransactionItem = { title: string; price: number; type: string; teacherId: number | null | undefined };
type BundleOrder = { bundleId: number | null; bundleTitle: string | null; bundleTeacherId: number | null; totalAmount: string | number };

// A bundle is sold as one product by its owner. It can have no order_items
// at all; do not substitute teachers of the included products for its seller.
export function transactionEmailItems(order: BundleOrder, items: TransactionItem[]): TransactionItem[] {
  if (order.bundleId != null) {
    return [{title:order.bundleTitle || "Bundle",price:Number(order.totalAmount),type:"bundle",teacherId:order.bundleTeacherId}];
  }
  return items;
}