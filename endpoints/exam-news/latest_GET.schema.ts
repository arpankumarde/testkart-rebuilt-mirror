import { z } from "zod";
import superjson from "superjson";
import type { PublicExamNewsCard } from "./list_GET.schema";
import type { ApplyWindow } from "../../helpers/examNewsApplyWindow";

export const schema = z.object({
  /** An exam slug, e.g. "ctet". Without one, or when the exam has no stories, the newest stories site-wide. */
  exam: z.string().trim().toLowerCase().max(120).optional(),
  limit: z.number().int().min(1).max(12).default(4),
});

export type InputType = z.input<typeof schema>;

export type LatestExamNewsCard = PublicExamNewsCard & ApplyWindow;

export type OutputType = {
  /** The exam asked for, when it exists. */
  exam: { name: string; slug: string } | null;
  /** True when the rows are that exam's own stories. */
  scoped: boolean;
  rows: LatestExamNewsCard[];
};

export const getExamNewsLatest = async (input: InputType, init?: RequestInit): Promise<OutputType> => {
  const params = new URLSearchParams();
  if (input.exam) params.set("exam", input.exam);
  if (input.limit !== undefined) params.set("limit", String(input.limit));
  const result = await fetch(`/_api/exam-news/latest?${params.toString()}`, {
    method: "GET",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};