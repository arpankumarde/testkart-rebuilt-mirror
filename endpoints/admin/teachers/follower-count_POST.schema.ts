import { z } from "zod";
import superjson from "superjson";
import type { OutputType as FollowerCountOutput } from "./follower-count_GET.schema";

/** Largest follower count an admin can save. */
export const FOLLOWER_COUNT_OVERRIDE_MAX = 10_000_000;

/** override: the count to show publicly, or null to go back to the real count. */
export const schema = z.object({
  teacherId: z.number().int().positive(),
  override: z
    .number()
    .int("Enter a whole number.")
    .min(0, "The count cannot be negative.")
    .max(FOLLOWER_COUNT_OVERRIDE_MAX, `The count cannot be more than ${FOLLOWER_COUNT_OVERRIDE_MAX.toLocaleString("en-IN")}.`)
    .nullable(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = FollowerCountOutput;

export const postAdminTeacherFollowerCount = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/admin/teachers/follower-count`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};