import { z } from "zod";
import superjson from "superjson";
import type { ExamEducator } from "../../../exams/educators_GET.schema";

export const schema = z.object({
  examId: z.coerce.number().int().positive(),
});

export type InputType = z.infer<typeof schema>;

export type IneligiblePick = {
  id: number;
  displayName: string;
  reason: string;
};

export type OutputType = {
  exam: { id: number; examName: string; fullName: string | null; examSlug: string; categoryName: string | null };
  /** The saved picks in display order, eligible or not. Empty means the exam uses the automatic top five. */
  selectedIds: number[];
  /** Saved picks the exam page skips, with the reason. */
  ineligible: IneligiblePick[];
  /** Every eligible educator for the exam (verified first), in automatic ranking order. */
  candidates: ExamEducator[];
  maxSelected: number;
};

export const getAdminExamFeaturedEducators = async (input: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(input);
  const searchParams = new URLSearchParams({ examId: String(validatedInput.examId) });
  const result = await fetch(`/_api/admin/exams/featured-educators/list?${searchParams.toString()}`, {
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