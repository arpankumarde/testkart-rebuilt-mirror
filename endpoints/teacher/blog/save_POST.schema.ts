import { z } from "zod";
import superjson from "superjson";
import {
  MAX_POST_COVER_ALT,
  MAX_POST_EXCERPT,
  MAX_POST_LENGTH,
  MAX_POST_SEO_DESCRIPTION,
  MAX_POST_SEO_TITLE,
  MAX_POST_SLUG,
  MAX_POST_TAG,
  MAX_POST_TAGS,
  MAX_POST_TITLE,
  tidyTags,
} from "../../../helpers/storePosts";
import type { OutputType as PostOutput } from "./post_GET.schema";

const optionalText = (max: number, name: string) => z.string().trim().max(max, `Use ${name} of up to ${max} characters.`).optional();

/* Fields marked optional were added later. An editor opened before then leaves them out, and the post keeps what it has. */
export const schema = z.object({
  /** Null for a new post. */
  id: z.number().int().positive().nullable(),
  title: z.string().trim().min(1, "Give the post a title.").max(MAX_POST_TITLE, `Use a title of up to ${MAX_POST_TITLE} characters.`),
  /** The address the teacher asked for. Blank makes one from the title, or keeps the address of a post that has been live. */
  slug: z.string().trim().max(MAX_POST_SLUG, "This web address is too long."),
  excerpt: z.string().trim().max(MAX_POST_EXCERPT, `Use a summary of up to ${MAX_POST_EXCERPT} characters.`),
  content: z.string().max(MAX_POST_LENGTH, "This post is too long. Shorten it and try again."),
  coverKey: z.string().min(1).max(300).nullable(),
  published: z.boolean(),
  type: z.string().max(MAX_POST_SLUG).optional(),
  coverAlt: optionalText(MAX_POST_COVER_ALT, "an image description"),
  tags: z
    .array(z.string().trim().max(MAX_POST_TAG, `Use tags of up to ${MAX_POST_TAG} characters.`))
    .transform(tidyTags)
    .refine((tags) => tags.length <= MAX_POST_TAGS, `Use up to ${MAX_POST_TAGS} tags.`)
    .optional(),
  seoTitle: optionalText(MAX_POST_SEO_TITLE, "a search title"),
  seoDescription: optionalText(MAX_POST_SEO_DESCRIPTION, "a search description"),
  /** When to publish it, for a post that is not published now. Null for a draft. */
  publishAt: z.date().nullable().optional(),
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