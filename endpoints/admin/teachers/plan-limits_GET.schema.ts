import { z } from "zod";
import superjson from "superjson";
import type { LimitOverrides, PlanLimits, PlanTier } from "../../../helpers/planLimits";
import type { PlanUsage } from "../../../helpers/planUsage";

export const schema = z.object({
  teacherId: z.coerce.number().int().positive(),
});

export type InputType = z.infer<typeof schema>;

/** planLimits: what the plan gives. overrides: what the admin set. effective: what is enforced. */
export type OutputType = {
  teacherId: number;
  planBaseName: PlanTier;
  planLimits: PlanLimits;
  overrides: LimitOverrides;
  effective: PlanLimits;
  usage: PlanUsage & { aiQuestionsToday: number };
  note: string | null;
  updatedAt: Date | null;
};

export const getAdminTeacherPlanLimits = async (query: InputType, init?: RequestInit): Promise<OutputType> => {
  const params = new URLSearchParams({ teacherId: String(query.teacherId) });
  const result = await fetch(`/_api/admin/teachers/plan-limits?${params.toString()}`, {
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