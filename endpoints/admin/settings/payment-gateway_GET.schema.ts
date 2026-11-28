import { z } from "zod";
import superjson from "superjson";
import type { CheckoutGateway, CheckoutPlatform } from "../../../helpers/checkoutGateway";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  gateways: Record<CheckoutPlatform, CheckoutGateway>;
  /** Live classes on the website; the app always pays for them through Cashfree. */
  liveGateway: CheckoutGateway;
  cashfreeMode: "sandbox" | "production" | "not_configured";
  payuConfigured: boolean;
};

export const getAdminPaymentGateway = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/settings/payment-gateway`, { method: "GET", ...init });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
