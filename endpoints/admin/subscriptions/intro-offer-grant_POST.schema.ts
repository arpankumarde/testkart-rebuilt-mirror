import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  teacherId: z.number().int().positive(),
  planId: z.number().int().positive(),
  price: z.number().min(1, "Enter at least ₹1."),
  validDays: z.number().int().min(1).max(90),
  note: z.string().trim().max(500).optional(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { offerId: number; replacedOfferId: number | null };

export const postGrantIntroOffer = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/admin/subscriptions/intro-offer-grant`, {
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