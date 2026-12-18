import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type BlogSite = {
  state: "none" | "live" | "off" | "plan_ended" | "suspended";
  /** Where the website opens, or null while it does not. */
  url: string | null;
  /** There is a website, the plan includes it and it is not suspended. */
  canChange: boolean;
  /** The plan includes a website, whether or not one was created. */
  eligible: boolean;
};

export type BlogPostSummary = {
  id: number;
  title: string;
  slug: string;
  coverUrl: string | null;
  published: boolean;
  /** When it first went live. Stays when the post is taken down. */
  publishedAt: Date | null;
  updatedAt: Date;
  categoryIds: number[];
};

export type BlogCategory = { id: number; name: string };

/** Drafts first, then published posts, newest first. Categories by name. */
export type OutputType = { site: BlogSite; posts: BlogPostSummary[]; categories: BlogCategory[] };

export const getTeacherBlogList = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/blog/list`, {
    method: "GET",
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