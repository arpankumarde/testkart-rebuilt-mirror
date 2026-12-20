import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "../helpers/useAuth";
import { CART_QUERY_KEY } from "../helpers/useCartQuery";
import { readGuestCart } from "../helpers/guestCart";
import { mergeGuestCart } from "../helpers/mergeGuestCart";
import { useCheckoutSignInActive } from "../helpers/checkoutSignInState";

/** After a student signs in, moves the items they picked while signed out into their cart. Renders nothing. */
export const GuestCartSync = () => {
  const { authState } = useAuth();
  const queryClient = useQueryClient();
  const userId = authState.type === "authenticated" ? authState.user.id : null;
  const isStudent = authState.type === "authenticated" && authState.user.role === "student";
  const checkoutActive = useCheckoutSignInActive();

  useEffect(() => {
    // A cart checkout moves the cart itself and says what changed; anything still here afterwards moves then.
    if (!isStudent || checkoutActive || readGuestCart().length === 0) return;
    void mergeGuestCart().then(async ({ added }) => {
      if (added === 0) return;
      // A cart read that started before the items arrived would be kept as the answer, so drop it first.
      await queryClient.cancelQueries({ queryKey: CART_QUERY_KEY });
      await queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
      toast.success(added === 1 ? "The item you picked is in your cart." : `The ${added} items you picked are in your cart.`);
    });
  }, [isStudent, userId, checkoutActive, queryClient]);

  return null;
};