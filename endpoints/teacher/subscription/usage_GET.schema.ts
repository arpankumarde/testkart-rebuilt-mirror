import { z } from "zod";
import superjson from "superjson";
import type { PlanLimits, PlanTier } from "../../../helpers/planLimits";
import type { PlanUsage } from "../../../helpers/planUsage";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  planBaseName: PlanTier;
  /** The plan's limits with any admin override for this teacher applied. */
  limits: PlanLimits;
  baseLimits?: PlanLimits;
  /** True when Testkart set one or more of this teacher's limits by hand. */
  customLimits: boolean;
  usage: PlanUsage & { aiQuestionsToday: number };
};

export const getTeacherSubscriptionUsage = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/subscription/usage`, {
    method: "GET",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};