import { z } from "zod";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

/** Raw XML: an RSS 2.0 feed of the 50 newest published Exam News stories. */
export type OutputType = string;

export const getExamNewsRss = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/exam-news/rss`, { method: "GET", ...init });
  if (!result.ok) throw new Error(`Failed to fetch the Exam News feed: ${result.status}`);
  return result.text();
};