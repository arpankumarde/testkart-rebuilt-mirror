import { useMutation } from "@tanstack/react-query";
import { getPaymentPayuRedirectUrl } from "../endpoints/payment/payu/redirect_GET.schema";
import { toast } from "sonner";
import { PurchaseDetailsRequiredError, usePurchaseDetailsGate } from "./usePurchaseDetailsGate";
import { startServerCheckout } from "./cashfreeCheckout";

const PAYMENT_QUERY_KEY = ["payment", "initiate"] as const;

/**
 * Starts cart checkout. The endpoint creates the order on the gateway admin Settings names:
 * Cashfree opens as a popup over the cart, PayU takes the whole tab (helpers/cashfreeCheckout).
 * Resolves once the tab is moving on; rejects when the popup is closed or fails.
 *
 * @param promoCodeId - The coupon the student chose, added on top of the teacher offers
 * @param useTcoins - Pay part of the order with Tcoins
 * @param autoPromoCodeIds - The automatic teacher offers the cart showed
 */
export const useInitiatePaymentMutation = () => {
  const ensurePurchaseDetails = usePurchaseDetailsGate();
  return useMutation<void, Error, { promoCodeId?: number; useTcoins?: boolean; autoPromoCodeIds?: number[] }>({
    mutationKey: PAYMENT_QUERY_KEY,
    mutationFn: async ({ promoCodeId, useTcoins, autoPromoCodeIds }) => {
      if (!(await ensurePurchaseDetails())) throw new PurchaseDetailsRequiredError();
      await startServerCheckout(getPaymentPayuRedirectUrl(promoCodeId, useTcoins, autoPromoCodeIds));
    },
    onError: (error) => {
      if (error instanceof PurchaseDetailsRequiredError) return;
      toast.error(error.message || "The payment was not completed.");
    },
  });
};
