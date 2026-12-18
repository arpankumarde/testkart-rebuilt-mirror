import { z } from "zod";
import superjson from "superjson";
import { MAX_CATEGORIES, MAX_POST_EXCERPT, MAX_POST_LENGTH, MAX_POST_SLUG, MAX_POST_TITLE } from "../../../helpers/storePosts";
import type { OutputType as PostOutput } from "./post_GET.schema";

export const schema = z.object({
  /** Null for a new post. */
  id: z.number().int().positive().nullable(),
  title: z.string().trim().min(1, "Give the post a title.").max(MAX_POST_TITLE, `Use a title of up to ${MAX_POST_TITLE} characters.`),
  /** The address the teacher asked for; blank makes one from the title. Ignored once the post has been live. */
  slug: z.string().trim().max(MAX_POST_SLUG, "This web address is too long."),
  excerpt: z.string().trim().max(MAX_POST_EXCERPT, `Use a summary of up to ${MAX_POST_EXCERPT} characters.`),
  content: z.string().max(MAX_POST_LENGTH, "This post is too long. Shorten it and try again."),
  coverKey: z.string().min(1).max(300).nullable(),
  published: z.boolean(),
  /** Left out, the post keeps the categories it has. */
  categoryIds: z.array(z.number().int().positive()).max(MAX_CATEGORIES).optional(),
  /** updatedAt of the version being edited, so one person cannot overwrite another's changes. Null for a new post. */
  updatedAt: z.date().nullable(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = PostOutput;

export const postTeacherBlogSave = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/blog/save`, {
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