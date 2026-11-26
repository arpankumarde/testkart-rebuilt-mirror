import { z } from "zod";
import superjson from "superjson";
import type { ReconIssue } from "../../../helpers/cashfreeRecon";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  env: string;
  lastRun: { startedAt: Date; finishedAt: Date | null; error: string | null } | null;
  issues: ReconIssue[];
};

export const getCashfreeRecon = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/payments/cashfree-recon`, { method: "GET", ...init });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
