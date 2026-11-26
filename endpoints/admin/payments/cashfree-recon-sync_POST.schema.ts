import { z } from "zod";
import superjson from "superjson";
import type { ReconRunResult } from "../../../helpers/cashfreeRecon";

export const schema = z.object({
  days: z.number().int().min(1).max(30).optional(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = ReconRunResult;

export const postCashfreeReconSync = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/payments/cashfree-recon-sync`, {
    method: "POST",
    body: superjson.stringify(body),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
