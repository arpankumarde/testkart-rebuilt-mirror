import { defineScreens } from "@floot/examples";
import type { LibrarySection, OrderItem, OutputType } from "../endpoints/orders/details_GET.schema";
import { studentSession } from "../helpers/luckyDwarfExampleData";

const item = (itemType: OrderItem["itemType"], title: string, price: number, orderItemId = 1): OrderItem => ({
  orderItemId,
  itemType,
  mockTestId: null,
  courseId: null,
  digitalProductId: null,
  bundleId: null,
  title,
  thumbnailUrl: null,
  priceAtPurchase: price,
});

const order = (items: OrderItem[], librarySections: LibrarySection[]): OutputType => {
  const total = items.reduce((sum, i) => sum + i.priceAtPurchase, 0);
  return {
    id: 1001,
    status: "completed",
    storeId: null,
    subtotal: total,
    discountAmount: 0,
    promoCode: null,
    totalAmount: total,
    createdAt: new Date("2026-12-26T06:00:00Z"),
    paymentTransactionId: "example-transaction",
    items,
    librarySections,
    paymentFailure: null,
    refund: null,
    retryInPlace: false,
  };
};

const world = (details: OutputType) => ({ "orders/details_GET": details });

export default defineScreens({
  backend: {
    "auth/session_GET": studentSession,
    "mentorship/packages/list_GET": { packages: [] },
    "spin-win/active_GET": { active: null },
  },
  screens: [
    {
      title: "Study note",
      route: "/order/1001",
      backend: world(order([item("product", "Example study note", 299)], ["notes"])),
    },
    {
      title: "Bundle of tests and notes",
      route: "/order/1001",
      backend: world(order([item("bundle", "Example bundle", 499)], ["tests", "notes"])),
    },
    {
      title: "Nothing to open",
      route: "/order/1001",
      backend: world(order([], [])),
    },
  ],
});
