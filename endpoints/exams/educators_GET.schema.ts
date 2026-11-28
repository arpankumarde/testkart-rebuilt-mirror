import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  examSlug: z.string().min(1),
});

export type InputType = z.infer<typeof schema>;

export type ExamEducator = {
  id: number;
  slug: string;
  displayName: string;
  avatarUrl: string | null;
  isVerified: boolean;
  /** The teacher's expertise area that names this exam, else their first one. */
  specialization: string | null;
  /** Review-weighted average across their published tests, courses and study notes, as on the profile page. */
  rating: number | null;
  reviewsCount: number;
  followerCount: number;
  /** Published, public courses + mock tests + study notes, across every exam. */
  resourceCount: number;
};

export type OutputType = {
  /** At most five educators with content in the exam, verified first, in display order. */
  educators: ExamEducator[];
  /** "manual" when an admin picked them for this exam, else the automatic top five. */
  selection: "manual" | "auto";
};

export const getExamEducators = async (input: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(input);
  const searchParams = new URLSearchParams({ examSlug: validatedInput.examSlug });
  const result = await fetch(`/_api/exams/educators?${searchParams.toString()}`, {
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