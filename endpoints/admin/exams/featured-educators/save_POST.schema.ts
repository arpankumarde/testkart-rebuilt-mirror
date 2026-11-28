import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  examId: z.number().int().positive(),
  /** In display order. An empty list resets the exam to the automatic top five. */
  teacherIds: z
    .array(z.number().int().positive())
    .max(5, "Pick at most 5 educators.")
    .refine((ids) => new Set(ids).size === ids.length, "Each educator can be picked only once."),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  selection: "manual" | "auto";
  selectedIds: number[];
};

export const postAdminSaveExamFeaturedEducators = async (
  body: InputType,
  init?: RequestInit
): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/admin/exams/featured-educators/save`, {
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