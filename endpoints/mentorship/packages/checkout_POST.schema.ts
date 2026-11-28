import { z } from "zod";
import superjson from "superjson";
import type { CashfreeMode } from "../../../helpers/cashfreeCheckout";
import type { PayuLiveFields } from "../../../helpers/liveCheckout";

/**
 * Starts a package: the student pays first, then picks class times for the paid classes. With
 * Cashfree the student sets up autopay (the shape without `kind`, which the app reads); with PayU
 * (website only) the first 4 weeks are paid on PayU's checkout, which also sets up PayU autopay for
 * the renewals. "completed" when the live class balance covered the first 4 weeks; such a package is
 * renewed with "Pay now".
 */
export const schema = z.object({
  teacherId: z.number().int().positive(),
  classesPerWeek: z.number().int().min(1).max(6),
  classMinutes: z.union([z.literal(25), z.literal(50)]),
});

export type InputType = z.infer<typeof schema>;

export type OutputType =
  | { kind?: undefined; packageId: string; subsSessionId: string; mode: CashfreeMode }
  | { kind: "payu"; packageId: string; orderId: number; payu: PayuLiveFields }
  | { kind: "completed"; packageId: string };

export const postMentorshipPackageCheckout = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/mentorship/packages/checkout`, {
    method: "POST",
    body: superjson.stringify(schema.parse(body)),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
