import { z } from "zod";
import superjson from "superjson";
import { MAX_STORE_ITEMS, STORE_ITEM_KINDS, type StoreItemKind } from "../../helpers/storeCheckoutPricing";

export const storeItemsSchema = z
  .array(
    z.object({
      kind: z.enum(STORE_ITEM_KINDS),
      id: z.number().int().positive(),
      /** One of the item's extra access plans; without it the main plan is bought. */
      planId: z.number().int().positive().nullish(),
    })
  )
  .min(1, "Your cart is empty.")
  .max(MAX_STORE_ITEMS, `You can pay for up to ${MAX_STORE_ITEMS} items at once.`);

export const schema = z.object({
  items: storeItemsSchema,
  code: z.string().trim().max(50).optional(),
});

export type InputType = z.infer<typeof schema>;

export type StoreQuoteItem = {
  kind: StoreItemKind;
  id: number;
  /** The plan this price is for; null for the main one. */
  planId: number | null;
  price: number;
  discount: number;
  /** Set when the item cannot be bought; it is then left out of the totals. */
  problem: string | null;
};

export type OutputType = {
  items: StoreQuoteItem[];
  subtotal: number;
  /** The teacher's offers that apply by themselves. */
  offers: { code: string; amount: number }[];
  /** The code the student typed, when it takes money off. */
  code: { code: string; amount: number } | null;
  codeError: string | null;
  /** The typed code is fine but adds nothing to the offers already applied. */
  codeNotNeeded: boolean;
  discount: number;
  total: number;
  publicCodes: {
    code: string;
    discountType: "percentage" | "fixed";
    discountValue: number;
    minPurchaseAmount: number | null;
    maxDiscountAmount: number | null;
  }[];
};

/** TeachApp's server calls this signed; the browser has no way to. */
export const postStoreQuote = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/store/quote`, {
    method: "POST",
    body: superjson.stringify(schema.parse(body)),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) throw new Error(superjson.parse<{ error: string }>(await result.text()).error);
  return superjson.parse<OutputType>(await result.text());
};