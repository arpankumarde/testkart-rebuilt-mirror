import { z } from "zod";
import superjson from "superjson";
import type { CartAutoCoupon } from "../../helpers/courseCouponOffer";
import type { AccessPlan } from "../../helpers/accessPlans";

export const schema = z.object({
  /** Set by clients that can show and pay for bundles. Without it bundles in the cart are left out. */
  bundles: z.boolean().optional(),
});

export type InputType = z.infer<typeof schema>;

/** The access plan a cart line buys. price and discountPrice on the line are that plan's. */
export type CartItemAccess = {
  /** null = the item's main plan. */
  accessPlanId: number | null;
  /** null = No expiry. */
  accessMonths: number | null;
  /** Every plan the item offers, shortest first; empty when it has only its main plan. */
  plans: AccessPlan[];
  /** When the student already has time-limited access: its current end (paying renews it from there, or from now if it has ended). */
  renewsUntil: Date | null;
};

export type CartItemTest = CartItemAccess & {
  type: 'test';
  cartItemId: number;
  mockTestId: number;
  slug: string;
  title: string;
  price: number;
  discountPrice: number | null;
  thumbnailUrl: string | null;
  creatorName: string | null;
};

export type CartItemCourse = CartItemAccess & {
  type: 'course';
  cartItemId: number;
  courseId: number;
  slug: string;
  title: string;
  price: number;
  discountPrice: number | null;
  thumbnailUrl: string | null;
  thumbnailImageUrl: string | null;
  teacherName: string | null;
};

export type CartItemDigitalProduct = CartItemAccess & {
  type: 'digitalProduct';
  cartItemId: number;
  digitalProductId: number;
  slug: string;
  title: string;
  price: number;
  discountPrice: number | null;
  thumbnailUrl: string | null;
  teacherName: string | null;
};

export type CartItemBundle = CartItemAccess & {
  type: 'bundle';
  cartItemId: number;
  bundleId: number;
  slug: string;
  title: string;
  price: number;
  discountPrice: number | null;
  thumbnailUrl: string | null;
  teacherName: string | null;
  itemCount: number;
};

export type CartItem = CartItemTest | CartItemCourse | CartItemDigitalProduct | CartItemBundle;

export type OutputType = {
  items: CartItem[];
  /** The largest of autoCoupons, or null. Kept for clients that read a single offer. */
  autoCoupon: CartAutoCoupon | null;
  /**
   * The teacher offers checkout applies by itself unless Tcoins are used, at
   * most one per course or study note. A coupon the student chooses is added
   * on top; the cart/quote endpoint prices that combination.
   */
  autoCoupons: CartAutoCoupon[];
};

export const getCartItems = async (
  params: InputType = { bundles: true },
  init?: RequestInit
): Promise<OutputType> => {
  const result = await fetch(params.bundles ? `/_api/cart/items?bundles=1` : `/_api/cart/items`, {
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