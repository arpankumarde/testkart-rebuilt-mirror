import { z } from "zod";
import superjson from "superjson";
import { MAX_CATEGORY_NAME } from "../../../helpers/storePosts";
import type { BlogCategory } from "./list_GET.schema";

export const schema = z.object({
  /** Null for a new category. */
  id: z.number().int().positive().nullable(),
  name: z.string().trim().min(1, "Give the category a name.").max(MAX_CATEGORY_NAME, `Use a name of up to ${MAX_CATEGORY_NAME} characters.`),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { category: BlogCategory };

export const postTeacherBlogSaveCategory = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/blog/save-category`, {
    method: "POST",
    body: superjson.stringify(body),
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