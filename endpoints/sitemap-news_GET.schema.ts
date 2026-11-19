import { z } from "zod";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

/** Raw XML: the Google News sitemap of Exam News stories published in the last 48 hours. */
export type OutputType = string;

export const getSitemapNews = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/sitemap-news`, { method: "GET", ...init });
  if (!result.ok) throw new Error(`Failed to fetch the news sitemap: ${result.status}`);
  return result.text();
};