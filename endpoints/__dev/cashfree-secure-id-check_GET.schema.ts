import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type CheckResult = {
  url: string;
  via: "plain" | "fixedIp";
  status: number | null;
  body: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  errorName: string | null;
};

export type OutputType = {
  results: CheckResult[];
  secretPresent: boolean;
  secretKind: "live" | "test" | "unknown";
};

export const getCashfreeSecureIdCheck = async (
  body: z.infer<typeof schema> = {},
  init?: RequestInit
): Promise<OutputType> => {
  schema.parse(body);

  const result = await fetch("/_api/__dev/cashfree-secure-id-check", {
    method: "GET",
    ...init,
  });

  const text = await result.text();
  if (!result.ok) {
    const error = superjson.parse<{ error: string }>(text);
    throw new Error(error.error);
  }
  return superjson.parse<OutputType>(text);
};