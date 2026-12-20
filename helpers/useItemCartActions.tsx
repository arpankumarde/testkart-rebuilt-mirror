import { useNavigate } from "react-router-dom";
import { useAddToCartMutation, useCartItemsQuery } from "./useCartQuery";
import { cartPlanDiffers, useCartPlanInput } from "./useItemAccessPlans";
import { cartItemRef } from "./cartItemPricing";
import { sameCartItem, type GuestCartKind } from "./guestCartRef";
import { trackFunnelEvent } from "./trackFunnelEvent";
import { useAuth } from "./useAuth";

const ITEM = {
  test: { plans: "mock_test", entity: "mock_test", input: (id: number) => ({ mockTestId: id }) },
  course: { plans: "course", entity: "course", input: (id: number) => ({ courseId: id }) },
  digitalProduct: { plans: "digital_product", entity: "digital_product", input: (id: number) => ({ digitalProductId: id }) },
  bundle: { plans: "course_bundle", entity: "bundle", input: (id: number) => ({ bundleId: id }) },
} as const;

/**
 * The two buy buttons of a paid item, on the plan picked on the page. "Add to
 * Cart" keeps the student on the page and then turns into "Go to Cart"; `buy`
 * puts the item in the cart and opens it. Pass a null id to switch it off.
 */
export function useItemCartActions(kind: GuestCartKind, id: number | null, from: "sidebar" | "note_page" | "bundle_page" | "mobile_bar") {
  const navigate = useNavigate();
  const { authState } = useAuth();
  const { data: cart } = useCartItemsQuery();
  const adding = useAddToCartMutation();
  const buying = useAddToCartMutation();
  const item = ITEM[kind];
  const planInput = useCartPlanInput(item.plans, id);

  const line = id === null ? undefined : cart?.items.find((i) => sameCartItem({ kind, id }, cartItemRef(i)));
  const planChanged = cartPlanDiffers(line, planInput);
  const isInCart = !!line && !planChanged;
  const label = planChanged
    ? adding.isPending ? "Updating..." : "Update Cart"
    : line ? "Go to Cart"
    : adding.isPending ? "Adding..." : "Add to Cart";

  const track = (action: "add" | "buy_now") => {
    if (id !== null) trackFunnelEvent("add_to_cart_click", { entity: item.entity, id }, { signedIn: authState.type === "authenticated", action, from });
  };
  const input = (itemId: number) => ({ ...item.input(itemId), ...(planInput.multiple ? { accessPlanId: planInput.accessPlanId } : {}) });

  const add = () => {
    if (id === null) return;
    if (isInCart) {
      navigate("/cart");
      return;
    }
    track("add");
    adding.mutate(input(id));
  };

  const buy = () => {
    if (id === null) return;
    track("buy_now");
    if (isInCart) {
      navigate("/cart");
      return;
    }
    buying.mutate(input(id), { onSuccess: () => navigate("/cart") });
  };

  return { label, add, buy, isAdding: adding.isPending, isBuying: buying.isPending };
}