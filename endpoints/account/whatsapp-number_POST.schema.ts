import { z } from "zod";
import superjson from "superjson";

export const schema = z
  .object({
    /** A 10-digit Indian mobile, or null / "" to go back to the mobile number. */
    whatsappNumber: z.string().max(20).nullable(),
  })
  .strict();

export type InputType = z.infer<typeof schema>;

/** The stored WhatsApp number: null when WhatsApp uses the mobile number. */
export type OutputType = { whatsappNumber: string | null };

export const postWhatsappNumber = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/account/whatsapp-number`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const parsed = superjson.parse<OutputType | { error: string }>(await result.text());
  if (!result.ok || "error" in (parsed as object)) {
    throw new Error((parsed as { error?: string }).error ?? "Could not save your WhatsApp number.");
  }
  return parsed as OutputType;
};