import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  token: z.string().min(1).max(600),
});

export type InputType = z.infer<typeof schema>;

export type OutputType =
  | { valid: true; displayName: string; email: string; mobile: string | null }
  | { valid: false; message: string };

export const postClaimAccountInspect = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/auth/claim-account/inspect`, {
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