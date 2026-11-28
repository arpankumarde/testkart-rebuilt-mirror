import { z } from "zod";
import superjson from "superjson";
import type { AccessPlan, AccessState } from "../../helpers/accessPlans";

export const schema = z.object({
  contentType: z.enum(["mock_test", "course", "digital_product", "course_bundle"]),
  contentId: z.coerce.number().int().positive(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  /** Every plan the item offers, shortest first. Empty for a free item. */
  plans: AccessPlan[];
  /** The signed-in student's access; owned false when signed out. */
  access: AccessState;
};

export const getAccessPlansItem = async (params: InputType, init?: RequestInit): Promise<OutputType> => {
  const validated = schema.parse(params);
  const query = new URLSearchParams({ contentType: validated.contentType, contentId: String(validated.contentId) });
  const result = await fetch(`/_api/access-plans/item?${query.toString()}`, {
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
