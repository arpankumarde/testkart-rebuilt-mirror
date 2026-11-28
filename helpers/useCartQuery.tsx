import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { getCartItems, CartItem } from "../endpoints/cart/items_GET.schema";
import { postCartQuote } from "../endpoints/cart/quote_POST.schema";
import { postCartAdd } from "../endpoints/cart/add_POST.schema";
import { postCartRemove } from "../endpoints/cart/remove_POST.schema";
import { trackStorefrontEvent } from "./trackStorefrontEvent";
import { toast } from "sonner";
import { parseErrorMessage } from "./parseErrorMessage";
import { useAuth } from "./useAuth";

export const CART_QUERY_KEY = ["cart", "items"];

export const useCartItemsQuery = () => {
  const { authState } = useAuth();
  
  return useQuery({
    queryKey: CART_QUERY_KEY,
    queryFn: () => getCartItems(),
    enabled: authState.type === "authenticated",
    staleTime: 15 * 60 * 1000, // 15 minutes - cart changes infrequently during a session
  });
};

/** Under CART_QUERY_KEY, so every cart change re-prices the coupons too. */
export const cartQuoteKey = (promoCodeId: number | null) => [...CART_QUERY_KEY, "quote", promoCodeId ?? 0];

/** The cart's teacher offers, the chosen coupon on top, and the Testkart coupons that could be picked. */
export const useCartQuoteQuery = (promoCodeId: number | null, enabled: boolean) =>
  useQuery({
    queryKey: cartQuoteKey(promoCodeId),
    queryFn: () => postCartQuote(promoCodeId ? { promoCodeId } : {}),
    enabled,
    staleTime: 60 * 1000,
    placeholderData: keepPreviousData,
  });

export const useAddToCartMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      mockTestId?: number;
      courseId?: number;
      digitalProductId?: number;
      /** null = the main plan; left out, an item already in the cart keeps its plan. */
      accessPlanId?: number | null;
    }) => postCartAdd(input),
    onSuccess: (data, variables) => {
      toast.success(data.message || "Item added to cart!");
      queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
      // Feeds the "added to cart" step of the teacher's Analytics funnel.
      if (variables.mockTestId) trackStorefrontEvent("add_to_cart", { entity: "mock_test", id: variables.mockTestId });
      else if (variables.courseId) trackStorefrontEvent("add_to_cart", { entity: "course", id: variables.courseId });
      else if (variables.digitalProductId) {
        trackStorefrontEvent("add_to_cart", { entity: "digital_product", id: variables.digitalProductId });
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
    mutationFn: postCartRemove,
    onMutate: async (variables) => {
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
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
    },
    onSuccess: () => {
        toast.success("Item removed from cart.");
    }
  });
};