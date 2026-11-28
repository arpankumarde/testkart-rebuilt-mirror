import { z } from "zod";
import superjson from "superjson";
import type { CashfreeCheckoutSession } from "../../helpers/cashfreeCheckout";
import type { PayuLiveFields } from "../../helpers/liveCheckout";

export const schema = z.object({ liveCourseId: z.string().uuid() });
export type InputType = z.infer<typeof schema>;
/** A Cashfree session (the shape the app reads), or PayU's form when the website pays live classes through PayU. */
export type OutputType = CashfreeCheckoutSession | { gateway: "payu"; orderId: number; payu: PayuLiveFields };

export const postLiveCoursePurchase = async (input: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/live-courses/purchase`, {
    method: "POST",
    body: superjson.stringify(schema.parse(input)),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string; details?: string }>(await result.text());
    throw new Error(errorObject.details || errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
