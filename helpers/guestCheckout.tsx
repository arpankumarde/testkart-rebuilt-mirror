import type { CartItem } from "../endpoints/cart/items_GET.schema";
import type { OutputType as CartQuote } from "../endpoints/cart/quote_POST.schema";
import { cartItemRef } from "./cartItemPricing";
import { formatOfferInr } from "./courseCouponOffer";
import { formatAccessDate } from "./accessPlans";
import { sameCartItem } from "./guestCartRef";
import type { GuestCartMerge } from "./mergeGuestCart";

/** What the visitor was looking at when they pressed Pay. */
export type ShownCart = {
  items: CartItem[];
  total: number;
  coupon: { promoCodeId: number; code: string } | null;
};

/**
 * Signing in can change an order: the account may own an item, have its own
 * cart, or have used the coupon. Returns what changed, in words for the
 * student, or null when they can pay exactly what they were shown.
 */
export function checkoutChanges(
  shown: ShownCart,
  account: { items: CartItem[]; quote: CartQuote; refused: GuestCartMerge["refused"] },
  now: Date = new Date()
): string | null {
  const changes: string[] = [];

  for (const refusal of account.refused) {
    const item = shown.items.find((i) => sameCartItem(cartItemRef(i), refusal));
    changes.push(`${item ? `"${item.title}"` : "An item"} was taken out. ${refusal.reason}`);
  }

  const extra = account.items.filter((i) => !shown.items.some((s) => sameCartItem(cartItemRef(s), cartItemRef(i))));
  if (extra.length > 0) {
    changes.push(
      extra.length === 1
        ? `"${extra[0].title}" was already in your account's cart.`
        : `${extra.length} more items were already in your account's cart.`
    );
  }

  for (const item of account.items) {
    if (item.renewsUntil && new Date(item.renewsUntil) > now) {
      changes.push(`You already have "${item.title}" until ${formatAccessDate(item.renewsUntil)}. Paying again adds to that time.`);
    }
  }

  if (account.items.length > 0) {
    if (shown.coupon && account.quote.chosen?.promoCodeId !== shown.coupon.promoCodeId) {
      changes.push(`${shown.coupon.code} was removed. ${account.quote.chosenError ?? "It does not apply to this order."}`);
    }
    if (Math.abs(account.quote.payable - shown.total) >= 0.01) {
      changes.push(`Your total is now ${formatOfferInr(account.quote.payable)}.`);
    }
  }

  if (changes.length === 0) return account.items.length === 0 ? "Your cart is empty." : null;
  return changes.join(" ");
}