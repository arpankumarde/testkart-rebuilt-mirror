import { z } from "zod";
import superjson from "superjson";
import { MAX_POST_TYPE_NAME, MAX_POST_TYPE_SLUG, type StorePostType } from "../../../helpers/storePosts";

export const schema = z.object({
  /** Null for a new type. */
  slug: z.string().min(1).max(80).nullable(),
  name: z
    .string()
    .trim()
    .min(1, "Give the content type a name.")
    .max(MAX_POST_TYPE_NAME, `Use a name of up to ${MAX_POST_TYPE_NAME} characters.`),
  /** The slug the teacher chose. Left out, a new type takes one from its name and an existing type keeps its own. */
  address: z.string().trim().max(MAX_POST_TYPE_SLUG, `Use a slug of up to ${MAX_POST_TYPE_SLUG} characters.`).optional(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { type: StorePostType };

export const postTeacherBlogSaveType = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/blog/save-type`, {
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