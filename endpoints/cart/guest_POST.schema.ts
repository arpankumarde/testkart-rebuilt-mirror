import { z } from "zod";
import superjson from "superjson";
import { GUEST_CART_KINDS, MAX_GUEST_CART_ITEMS, type GuestCartKind } from "../../helpers/guestCartRef";
import type { OutputType as CartItemsOutput } from "./items_GET.schema";
import type { OutputType as CartQuote } from "./quote_POST.schema";

export const schema = z.object({
  items: z
    .array(
      z.object({
        kind: z.enum(GUEST_CART_KINDS),
        id: z.number().int().positive().max(2147483647),
        /** null or left out = the main plan. A plan that is no longer offered falls back to it. */
        accessPlanId: z.number().int().positive().max(2147483647).nullable().optional(),
      })
    )
    .min(1)
    .max(MAX_GUEST_CART_ITEMS),
  /** The coupon the visitor chose, by id (from the coupon list) or by code (typed). */
  promoCodeId: z.number().int().positive().max(2147483647).optional(),
  code: z.string().trim().min(1).max(64).optional(),
});

export type InputType = z.infer<typeof schema>;

/** cart/items and cart/quote for a cart that lives in the browser. cartItemId is negative: there is no cart row behind it. */
export type OutputType = CartItemsOutput & {
  quote: CartQuote;
  /** Items the browser should drop: no longer on sale, or inside a bundle in this cart (its title in inBundle). */
  unavailable: { kind: GuestCartKind; id: number; inBundle?: string }[];
};

export const postCartGuest = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/cart/guest`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }

  return superjson.parse<OutputType>(await result.text());
};