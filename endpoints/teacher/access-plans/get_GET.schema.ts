import { z } from "zod";
import superjson from "superjson";
import type { AccessPlan } from "../../../helpers/accessPlans";

export const ACCESS_PLAN_KINDS = ["mock_test", "course", "digital_product", "course_bundle"] as const;

export const schema = z.object({
  contentType: z.enum(ACCESS_PLAN_KINDS),
  contentId: z.coerce.number().int().positive(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  /** Length of the main plan (the item's own price); null = No expiry. */
  mainMonths: number | null;
  /** The item's own price as students pay it now; 0 for a free item, which has no plans. */
  mainPrice: number;
  /** Up to two more plans. */
  extras: AccessPlan[];
  /** False when the teacher's plan does not allow access plans and this item has none yet; lockedMessage says why. */
  canAddPlans: boolean;
  lockedMessage: string | null;
};

export const getTeacherAccessPlans = async (params: InputType, init?: RequestInit): Promise<OutputType> => {
  const validated = schema.parse(params);
  const query = new URLSearchParams({ contentType: validated.contentType, contentId: String(validated.contentId) });
  const result = await fetch(`/_api/teacher/access-plans/get?${query.toString()}`, {
    method: "GET",
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
