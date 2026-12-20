import { checkoutChanges, type ShownCart } from "./guestCheckout";
import { guestCartItemId, guestCartRefOf, GUEST_CART_KINDS, MAX_GUEST_CART_ITEMS } from "./guestCartRef";
import { readGuestCart, removeGuestCartItems, withGuestCartItem, writeGuestCart, type GuestCartItem } from "./guestCart";
import type { CartItem } from "../endpoints/cart/items_GET.schema";
import type { OutputType as CartQuote } from "../endpoints/cart/quote_POST.schema";

const NOW = new Date("2027-01-01T00:00:00Z");

const test = (id: number, title: string, renewsUntil: Date | null = null): CartItem => ({
  type: "test",
  cartItemId: id,
  mockTestId: id,
  slug: `t-${id}`,
  title,
  price: 100,
  discountPrice: null,
  thumbnailUrl: null,
  creatorName: null,
  accessPlanId: null,
  accessMonths: null,
  plans: [],
  renewsUntil,
});

const quote = (payable: number, over: Partial<CartQuote> = {}): CartQuote => ({
  subtotal: payable,
  lines: [],
  autoOffers: [],
  teacherDiscount: 0,
  chosen: null,
  chosenError: null,
  discountAmount: 0,
  payable,
  coupons: [],
  ...over,
});

const SAVE10 = { promoCodeId: 7, code: "SAVE10" };
const chosen = { ...SAVE10, source: "platform" as const, discountAmount: 10, eligibleItems: [], replacesAutoOn: [], replacesAutoOnItems: [] };
const shown = (over: Partial<ShownCart> = {}): ShownCart => ({ items: [test(1, "SSC Mock")], total: 100, coupon: null, ...over });

describe("what changed for a visitor's order after sign-in", () => {
  it("lets an unchanged order go straight to payment", () => {
    expect(checkoutChanges(shown(), { items: [test(1, "SSC Mock")], quote: quote(100), refused: [] }, NOW)).toBeNull();
    expect(
      checkoutChanges(shown({ total: 90, coupon: SAVE10 }), { items: [test(1, "SSC Mock")], quote: quote(90, { chosen }), refused: [] }, NOW)
    ).toBeNull();
  });

  it("names an item the account already owns", () => {
    const message = checkoutChanges(
      shown(),
      { items: [], quote: quote(0), refused: [{ kind: "test", id: 1, reason: "You already own this." }] },
      NOW
    );
    expect(message).toBe('"SSC Mock" was taken out. You already own this.');
  });

  it("stops for items that were already in the account's cart, with the new total", () => {
    const message = checkoutChanges(shown(), { items: [test(1, "SSC Mock"), test(2, "Old Pick")], quote: quote(200), refused: [] }, NOW);
    expect(message).toContain('"Old Pick" was already in your account\'s cart.');
    expect(message).toContain("Your total is now ₹200.");
  });

  it("says why a coupon stopped applying", () => {
    const message = checkoutChanges(
      shown({ total: 90, coupon: SAVE10 }),
      { items: [test(1, "SSC Mock")], quote: quote(100, { chosenError: "You have already used this promo code." }), refused: [] },
      NOW
    );
    expect(message).toBe("SAVE10 was removed. You have already used this promo code. Your total is now ₹100.");
  });

  it("warns before paying again for access that is still running, not for access that ended", () => {
    const until = (date: string) =>
      checkoutChanges(shown(), { items: [test(1, "SSC Mock", new Date(date))], quote: quote(100), refused: [] }, NOW);
    expect(until("2027-06-01T00:00:00Z")).toContain('You already have "SSC Mock" until');
    expect(until("2026-06-01T00:00:00Z")).toBeNull();
  });
});

describe("a visitor's cart in the browser", () => {
  beforeEach(() => writeGuestCart([]));
  afterAll(() => writeGuestCart([]));

  it("gives every item its own negative id and finds the item back from it", () => {
    const ids = GUEST_CART_KINDS.flatMap((kind) => [1, 2, 3, 6997].map((id) => ({ kind, id })));
    const cartIds = ids.map((i) => guestCartItemId(i.kind, i.id));
    expect(new Set(cartIds).size).toBe(ids.length);
    expect(cartIds.every((id) => id < 0)).toBe(true);
    expect(cartIds.map(guestCartRefOf)).toEqual(ids);
    expect(guestCartRefOf(12)).toBeNull();
  });

  it("keeps an item once, changes its plan only when asked, and stops when full", () => {
    let items: GuestCartItem[] = withGuestCartItem([], { kind: "course", id: 5, accessPlanId: 3 });
    expect(withGuestCartItem(items, { kind: "course", id: 5 })).toBe(items);
    items = withGuestCartItem(items, { kind: "course", id: 5, accessPlanId: null });
    expect(items.length).toBe(1);
    expect(items[0].accessPlanId).toBeNull();
    while (items.length < MAX_GUEST_CART_ITEMS) items = withGuestCartItem(items, { kind: "test", id: items.length });
    expect(() => withGuestCartItem(items, { kind: "test", id: 999 })).toThrowError(/can hold 20 items/);
  });

  it("survives a reload, and drops broken and month-old entries", () => {
    const now = Date.now();
    localStorage.setItem(
      "tk_guest_cart",
      JSON.stringify([
        { kind: "test", id: 1, addedAt: now },
        { kind: "liveTest", id: 2, addedAt: now },
        { kind: "course", id: "3", addedAt: now },
        { kind: "course", id: 4, addedAt: now - 31 * 24 * 3600 * 1000 },
        { kind: "digitalProduct", id: 5, accessPlanId: 9, addedAt: now },
      ])
    );
    expect(readGuestCart().map((i) => i.id)).toEqual([1, 5]);
    removeGuestCartItems([{ kind: "test", id: 5 }]);
    expect(readGuestCart().map((i) => i.id)).toEqual([1, 5]);
    removeGuestCartItems([{ kind: "digitalProduct", id: 5 }]);
    expect(readGuestCart().map((i) => i.id)).toEqual([1]);
  });
});