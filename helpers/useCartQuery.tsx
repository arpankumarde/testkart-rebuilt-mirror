import { useCallback } from "react";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { getCartItems, CartItem, type OutputType as CartItemsOutput } from "../endpoints/cart/items_GET.schema";
import { postCartQuote, type OutputType as CartQuote } from "../endpoints/cart/quote_POST.schema";
import { postCartGuest, type OutputType as GuestCart } from "../endpoints/cart/guest_POST.schema";
import { postCartAdd } from "../endpoints/cart/add_POST.schema";
import { postCartRemove } from "../endpoints/cart/remove_POST.schema";
import { trackStorefrontEvent } from "./trackStorefrontEvent";
import { toast } from "sonner";
import { parseErrorMessage } from "./parseErrorMessage";
import { useAuth } from "./useAuth";
import { cartItemRef } from "./cartItemPricing";
import { readGuestCart, removeGuestCartItems, useGuestCart, withGuestCartItem, writeGuestCart, type GuestCartItem } from "./guestCart";
import { guestCartRefOf, sameCartItem, type GuestCartRef } from "./guestCartRef";

export const CART_QUERY_KEY = ["cart", "items"];

type ChosenRef = { promoCodeId?: number; code?: string };

const EMPTY_GUEST_CART: GuestCart = {
  items: [],
  autoCoupon: null,
  autoCoupons: [],
  quote: {
    subtotal: 0,
    lines: [],
    autoOffers: [],
    teacherDiscount: 0,
    chosen: null,
    chosenError: null,
    discountAmount: 0,
    payable: 0,
    coupons: [],
  },
  unavailable: [],
};

type Dropped = GuestCart["unavailable"];

function droppedMessage(gone: Dropped): string {
  const bundled = gone.filter((g) => g.inBundle);
  if (bundled.length === gone.length) {
    return bundled.length === 1
      ? `An item in your cart is part of the bundle "${bundled[0].inBundle}", so it was taken out.`
      : `${bundled.length} items in your cart are part of a bundle you added, so they were taken out.`;
  }
  return gone.length === 1 ? "An item in your cart is no longer on sale, so it was removed." : `${gone.length} items in your cart can no longer be bought, so they were removed.`;
}

/** Prices a visitor's cart, newest item first like cart/items, and drops stored items the server says to drop. */
async function loadGuestCart(items: GuestCartItem[], chosen: ChosenRef = {}): Promise<GuestCart> {
  if (items.length === 0) return EMPTY_GUEST_CART;
  const refs = [...items].reverse().map(({ kind, id, accessPlanId }) => ({ kind, id, accessPlanId: accessPlanId ?? null }));
  const cart = await postCartGuest({ items: refs, ...chosen });
  const stored = readGuestCart();
  const gone = cart.unavailable.filter((u) => stored.some((i) => sameCartItem(u, i)));
  if (gone.length > 0) {
    removeGuestCartItems(gone);
    toast.info(droppedMessage(gone));
  }
  return cart;
}

/** Under CART_QUERY_KEY too. The cart's contents are part of the key, so every change prices afresh. */
const guestCartKey = (items: GuestCartItem[], promoCodeId: number | null) => [
  ...CART_QUERY_KEY,
  "guest",
  items.map((i) => `${i.kind}:${i.id}:${i.accessPlanId ?? 0}`).join(","),
  promoCodeId ?? 0,
];

const GUEST_STALE_MS = 60 * 1000;

/** The cart: the account's when signed in, the one kept in this browser when signed out. */
export const useCartItemsQuery = () => {
  const { authState } = useAuth();
  const guestItems = useGuestCart();
  const isGuest = authState.type === "unauthenticated";

  return useQuery<CartItemsOutput>({
    queryKey: isGuest ? guestCartKey(guestItems, null) : CART_QUERY_KEY,
    queryFn: () => (isGuest ? loadGuestCart(guestItems) : getCartItems()),
    enabled: authState.type !== "loading",
    staleTime: isGuest ? GUEST_STALE_MS : 15 * 60 * 1000, // 15 minutes - cart changes infrequently during a session
    // While a changed guest cart is priced, keep showing the items that are still in it.
    placeholderData: (previous, previousQuery) =>
      isGuest && previous && previousQuery?.queryKey[CART_QUERY_KEY.length] === "guest"
        ? { ...previous, items: previous.items.filter((item) => guestItems.some((g) => sameCartItem(g, cartItemRef(item)))) }
        : undefined,
  });
};

/** Under CART_QUERY_KEY, so every cart change re-prices the coupons too. */
export const cartQuoteKey = (promoCodeId: number | null) => [...CART_QUERY_KEY, "quote", promoCodeId ?? 0];

/** The cart's teacher offers, the chosen coupon on top, and the Testkart coupons that could be picked. */
export const useCartQuoteQuery = (promoCodeId: number | null, enabled: boolean) => {
  const { authState } = useAuth();
  const guestItems = useGuestCart();
  const isGuest = authState.type === "unauthenticated";

  return useQuery<CartQuote | GuestCart, Error, CartQuote>({
    queryKey: isGuest ? guestCartKey(guestItems, promoCodeId) : cartQuoteKey(promoCodeId),
    queryFn: () => {
      const chosen = promoCodeId ? { promoCodeId } : {};
      return isGuest ? loadGuestCart(guestItems, chosen) : postCartQuote(chosen);
    },
    select: (data) => ("quote" in data ? data.quote : data),
    enabled,
    staleTime: 60 * 1000,
    placeholderData: keepPreviousData,
  });
};

/**
 * Prices a coupon against the cart on screen. A coupon that fits is kept in the
 * cache, so applying it shows its price at once.
 */
export const usePriceCartCoupon = () => {
  const queryClient = useQueryClient();
  const { authState } = useAuth();
  const isGuest = authState.type === "unauthenticated";

  return useCallback(
    async (ref: ChosenRef): Promise<CartQuote> => {
      if (!isGuest) {
        const quote = await postCartQuote(ref);
        if (quote.chosen) queryClient.setQueryData(cartQuoteKey(quote.chosen.promoCodeId), quote);
        return quote;
      }
      const items = readGuestCart();
      const cart = await loadGuestCart(items, ref);
      if (cart.quote.chosen) queryClient.setQueryData(guestCartKey(items, cart.quote.chosen.promoCodeId), cart);
      return cart.quote;
    },
    [isGuest, queryClient]
  );
};

type AddToCartInput = {
  mockTestId?: number;
  courseId?: number;
  digitalProductId?: number;
  bundleId?: number;
  /** null = the main plan; left out, an item already in the cart keeps its plan. */
  accessPlanId?: number | null;
};

function guestRef({ mockTestId, courseId, digitalProductId, bundleId, accessPlanId }: AddToCartInput): GuestCartRef {
  const plan = accessPlanId === undefined ? {} : { accessPlanId };
  if (mockTestId) return { kind: "test", id: mockTestId, ...plan };
  if (courseId) return { kind: "course", id: courseId, ...plan };
  if (digitalProductId) return { kind: "digitalProduct", id: digitalProductId, ...plan };
  if (bundleId) return { kind: "bundle", id: bundleId, ...plan };
  throw new Error("Failed to add item to cart.");
}

export const useAddToCartMutation = () => {
  const queryClient = useQueryClient();
  const { authState } = useAuth();
  const isSignedIn = authState.type === "authenticated";

  // Priced before it is kept, so an item that cannot be bought never enters the cart and the new cart shows at once.
  const addToGuestCart = async (input: AddToCartInput) => {
    const ref = guestRef(input);
    const before = readGuestCart();
    const next = withGuestCartItem(before, ref);
    if (next === before) return { message: "Item is already in your cart." };
    const cart = await queryClient.fetchQuery({
      queryKey: guestCartKey(next, null),
      queryFn: () => loadGuestCart(next),
      staleTime: GUEST_STALE_MS,
    });
    const refused = cart.unavailable.find((u) => sameCartItem(u, ref));
    if (refused) {
      throw new Error(refused.inBundle ? `This item is part of the bundle "${refused.inBundle}" in your cart.` : "This item is not on sale right now.");
    }
    writeGuestCart(withGuestCartItem(readGuestCart(), ref));
    return { message: next.length === before.length ? "Plan updated in your cart." : "Item added to cart successfully." };
  };

  return useMutation({
    mutationFn: (input: AddToCartInput) => (isSignedIn ? postCartAdd(input) : addToGuestCart(input)),
    onSuccess: (data, variables) => {
      toast.success(data.message || "Item added to cart!");
      if (isSignedIn) queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
      // Feeds the "added to cart" step of the teacher's Analytics funnel.
      if (variables.mockTestId) trackStorefrontEvent("add_to_cart", { entity: "mock_test", id: variables.mockTestId });
      else if (variables.courseId) trackStorefrontEvent("add_to_cart", { entity: "course", id: variables.courseId });
      else if (variables.digitalProductId) {
        trackStorefrontEvent("add_to_cart", { entity: "digital_product", id: variables.digitalProductId });
      } else if (variables.bundleId) {
        trackStorefrontEvent("add_to_cart", { entity: "bundle", id: variables.bundleId });
      }
    },
    onError: (error) => {
      toast.error(parseErrorMessage(error) || "Failed to add item to cart.");
    },
  });
};

export const useRemoveFromCartMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { cartItemId: number }) => {
      const guestItem = guestCartRefOf(input.cartItemId);
      if (guestItem) removeGuestCartItems([guestItem]);
      else await postCartRemove(input);
    },
    onMutate: async (variables) => {
      if (guestCartRefOf(variables.cartItemId)) return {};
      await queryClient.cancelQueries({ queryKey: CART_QUERY_KEY });
      const previousCartData = queryClient.getQueryData<{ items: CartItem[] }>(CART_QUERY_KEY);
      
      if (previousCartData) {
        queryClient.setQueryData<{ items: CartItem[] }>(CART_QUERY_KEY, {
          ...previousCartData,
          items: previousCartData.items.filter(
            (item) => item.cartItemId !== variables.cartItemId
          ),
        });
      }
      
      return { previousCartData };
    },
    onError: (err, variables, context) => {
      if (context?.previousCartData) {
        queryClient.setQueryData(CART_QUERY_KEY, context.previousCartData);
      }
      toast.error("Failed to remove item. Please try again.");
    },
    onSettled: (_data, _error, variables) => {
      if (!guestCartRefOf(variables.cartItemId)) queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
    },
    onSuccess: () => {
        toast.success("Item removed from cart.");
    }
  });
};