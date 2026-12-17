import { z } from "zod";
import superjson from "superjson";
import type { CashfreeCheckoutSession } from "../../helpers/cashfreeCheckout";
import type { PayuFields } from "../payment/payu/initiate_POST.schema";
import { storeItemsSchema } from "./quote_POST.schema";

export const schema = z.object({
  items: storeItemsSchema,
  code: z.string().trim().max(50).optional(),
  /** The total the student saw (store/quote). Checkout stops when the price has gone up since. */
  expectedTotal: z.number().nonnegative(),
});

export type InputType = z.infer<typeof schema>;

/** PayU's form fields, a Cashfree session, or "free" for an order with nothing left to pay, already completed. */
export type OutputType =
  | PayuFields
  | { gateway: "free"; orderId: number }
  | { gateway: "cashfree"; orderId: number; amount: string; cashfree: CashfreeCheckoutSession };

/** TeachApp's server calls this signed; the browser has no way to. */
export const postStoreCheckout = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/store/checkout`, {
    method: "POST",
    body: superjson.stringify(schema.parse(body)),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) throw new Error(superjson.parse<{ error: string }>(await result.text()).error);
  return superjson.parse<OutputType>(await result.text());
};