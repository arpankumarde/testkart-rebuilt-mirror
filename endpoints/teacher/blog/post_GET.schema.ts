import { z } from "zod";
import superjson from "superjson";
import type { BlogPostSummary, BlogSite } from "./list_GET.schema";

export const schema = z.object({ id: z.coerce.number().int().positive() });

export type InputType = z.infer<typeof schema>;

export type BlogPost = BlogPostSummary & {
  excerpt: string;
  content: string;
  coverKey: string | null;
  seoTitle: string;
  seoDescription: string;
};

export type OutputType = { site: BlogSite; post: BlogPost };

export const getTeacherBlogPost = async (query: InputType, init?: RequestInit): Promise<OutputType> => {
  const params = new URLSearchParams({ id: String(query.id) });
  const result = await fetch(`/_api/teacher/blog/post?${params.toString()}`, {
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