import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  q: z.string().trim().min(2, "Type at least 2 characters").max(100),
});

export type InputType = z.infer<typeof schema>;

export type SearchExamMatch = {
  id: number;
  examName: string;
  examSlug: string;
};

export type SearchIntentCounts = {
  prepare: { tests: number; courses: number; notes: number; bundles: number; total: number };
  tutor: { teachers: number; organizations: number; total: number };
  news: { total: number };
};

export type OutputType = {
  /** How the topic reads in headings: the exam's own casing ("NEET") when the query names one, else the query. */
  label: string;
  /** Exams the query names, best match first, for the exam guide links. Empty when it names none. */
  exams: SearchExamMatch[];
  counts: SearchIntentCounts;
};

export const getSearchIntents = async (input: InputType, init?: RequestInit): Promise<OutputType> => {
  const validated = schema.parse(input);
  const searchParams = new URLSearchParams({ q: validated.q });
  const result = await fetch(`/_api/search/intents?${searchParams.toString()}`, {
    method: "GET",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error || "Search failed");
  }
  return superjson.parse<OutputType>(await result.text());
};
