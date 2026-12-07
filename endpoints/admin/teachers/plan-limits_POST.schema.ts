import { z } from "zod";
import superjson from "superjson";
import { limitOverridesSchema } from "../../../helpers/planLimits";
import type { OutputType as LimitsOutput } from "./plan-limits_GET.schema";

export const schema = z.object({
  teacherId: z.number().int().positive(),
  /** The full set of overrides to keep. An empty object clears them all. */
  overrides: limitOverridesSchema,
  note: z.string().trim().max(1000).nullable().optional(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = LimitsOutput;

export const postAdminTeacherPlanLimits = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/admin/teachers/plan-limits`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};