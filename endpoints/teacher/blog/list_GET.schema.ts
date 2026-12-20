import { z } from "zod";
import superjson from "superjson";
import type { StorePostType } from "../../../helpers/storePosts";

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
  type: string;
  title: string;
  slug: string;
  coverUrl: string | null;
  coverAlt: string;
  published: boolean;
  /** When it first went live. Stays when the post is taken down. */
  publishedAt: Date | null;
  /** When a scheduled post goes live. Null for drafts and published posts. */
  publishAt: Date | null;
  updatedAt: Date;
  tags: string[];
};

/** A post in the list, with its summary or else the start of its text. */
export type BlogPostRow = BlogPostSummary & { summary: string };

/** Drafts and scheduled posts first, then published ones, newest first. */
export type OutputType = {
  site: BlogSite;
  posts: BlogPostRow[];
  /** Always empty. An editor opened before categories were removed stops working without it. */
  categories: never[];
  /** The types the teacher added. Posts can also have an older one: see allPostTypes in helpers/storePosts. */
  ownTypes: StorePostType[];
};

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