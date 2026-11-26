import { z } from "zod";
import superjson from "superjson";

export const CLOSE_REASON_MIN = 10;
export const CLOSE_REASON_MAX = 1000;

export const schema = z.object({
  reason: z
    .string({ required_error: "Please tell us why you are closing your account." })
    .trim()
    .min(CLOSE_REASON_MIN, `Please tell us why you are closing your account (at least ${CLOSE_REASON_MIN} characters).`)
    .max(CLOSE_REASON_MAX, `Please keep the reason under ${CLOSE_REASON_MAX} characters.`),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  success: boolean;
  message: string;
};

export const postAccountCloseRequest = async (
  body: InputType,
  init?: RequestInit
): Promise<OutputType> => {
  const result = await fetch(`/_api/account/close-request`, {
    method: "POST",
    body: superjson.stringify(body),
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error || "Failed to submit account closure request");
  }

  return superjson.parse<OutputType>(await result.text());
};