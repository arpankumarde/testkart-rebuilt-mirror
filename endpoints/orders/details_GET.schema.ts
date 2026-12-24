import { z } from "zod";
import superjson from "superjson";
import { Selectable } from "kysely";
import { Orders } from "../../helpers/schema";
import type { PaymentFailureReason } from "../../helpers/paymentFailureReason";

export const schema = z.object({
  id: z.number().int().positive(),
});

export type InputType = z.infer<typeof schema>;

export type ItemType =
  | "test"
  | "course"
  | "product"
  | "bundle"
  // Additive members (29-11-2026): live courses, 1:1 classes and 1:1 plan orders. Older
  // mobile builds show the raw value as the item's kind label, so keep new members readable.
  | "liveCourse"
  | "mentorship"
  | "liveClassPlan";

export type OrderItem = {
  orderItemId: number;
  itemType: ItemType;
  mockTestId: number | null;
  courseId: number | null;
  digitalProductId: number | null;
  bundleId: number | null;
  // Only on bundle items, for a link to the bundle page.
  bundleSlug?: string | null;
  // Only on liveCourse items, so a retry can send the student back to the live course page.
  liveCourseId?: string | null;
  liveCourseSlug?: string | null;
  // Only on test, course and study note items: the access plan bought (null = the main plan),
  // so a retry through the cart re-adds the same plan.
  accessPlanId?: number | null;
  title: string;
  thumbnailUrl: string | null;
  priceAtPurchase: number;
};

/** A section of the student console where a purchase can be opened. */
export type LibrarySection = "tests" | "liveTests" | "courses" | "notes" | "liveCourses" | "classes";

export type OutputType = {
  id: number;
  status: Selectable<Orders>["status"];
  // The teacher's TeachApp store it was bought on, or null for Testkart.
  storeId: number | null;
  subtotal: number;
  discountAmount: number;
  promoCode: string | null;
  totalAmount: number;
  createdAt: Date | null;
  paymentTransactionId: string | null;
  items: OrderItem[];
  // Where the purchase can be opened, bundles by their contents; empty until the order is completed.
  librarySections: LibrarySection[];
  // Only for failed and cancelled orders with a PayU reason on record
  paymentFailure: {
    reason: PaymentFailureReason;
    message: string;
  } | null;
  // Only for refunded orders; refundedAt is null for refunds made before it was recorded.
  refund: {
    refundedAt: Date | null;
    reason: string | null;
  } | null;
  // True when Retry Payment pays this same order again through orders/retry-payment.
  retryInPlace: boolean;
};

export const getOrdersDetails = async (
  params: InputType,
  init?: RequestInit
): Promise<OutputType> => {
  const validatedParams = schema.parse(params);
  const searchParams = new URLSearchParams({
    id: validatedParams.id.toString(),
  });

  const result = await fetch(`/_api/orders/details?${searchParams.toString()}`, {
    method: "GET",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(
      await result.text()
    );
    throw new Error(errorObject.error);
  }

  return superjson.parse<OutputType>(await result.text());
};