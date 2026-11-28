import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  productId: z.coerce.number().int().positive(),
  textId: z.coerce.number().int().positive(),
});

export type InputType = z.infer<typeof schema>;

/** One text note of a study note. Free-preview texts are public; the rest need a purchase. */
export type OutputType = {
  id: number;
  title: string;
  /** Sanitized HTML. */
  content: string;
};

export const getShopNoteText = async (params: InputType, init?: RequestInit): Promise<OutputType> => {
  const query = new URLSearchParams({ productId: String(params.productId), textId: String(params.textId) });
  const result = await fetch(`/_api/shop/note-text?${query.toString()}`, {
    method: "GET",
    cache: "no-store",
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