import { z } from "zod";
import superjson from "superjson";
import { accessMonthsSchema, extraPlanInputSchema, MAX_ACCESS_PLANS } from "../../../helpers/accessPlans";
import { ACCESS_PLAN_KINDS, type OutputType as PlansOutput } from "./get_GET.schema";

export const schema = z.object({
  contentType: z.enum(ACCESS_PLAN_KINDS),
  contentId: z.number().int().positive(),
  /** Length of the main plan (the item's own price); null = No expiry. */
  mainMonths: accessMonthsSchema,
  extras: z.array(extraPlanInputSchema).max(MAX_ACCESS_PLANS - 1),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = PlansOutput;

export const postTeacherAccessPlansSave = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validated = schema.parse(body);
  const result = await fetch(`/_api/teacher/access-plans/save`, {
    method: "POST",
    body: superjson.stringify(validated),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
