import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  token: z.string().min(1).max(600),
});

export type InputType = z.infer<typeof schema>;

/** The same body as the OTP sign-in endpoints (helpers/loginAccount startLoginSession). */
export type OutputType = {
  user: { id: number; displayName: string; mobileNumber: string | null; mobileVerified: boolean };
  token: string;
};

export const postClaimAccountRedeem = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/auth/claim-account/redeem`, {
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