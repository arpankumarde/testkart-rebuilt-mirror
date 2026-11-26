import { z } from "zod";
import superjson from "superjson";
import type { ReconSummary } from "../../../helpers/cashfreeRecon";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type OutputType = ReconSummary;

export const getCashfreePayouts = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/finance/cashfree-payouts`, { method: "GET", ...init });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
