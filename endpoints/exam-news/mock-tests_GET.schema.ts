import { z } from "zod";
import superjson from "superjson";
import type { ItemPriceProps } from "../../helpers/homepageItemUtils";

export const schema = z.object({ slug: z.string().trim().min(1).max(300) });
export type InputType = z.infer<typeof schema>;

export type ExamNewsMockTest = {
  id: number;
  title: string;
  href: string;
  thumbnailUrl: string | null;
  teacherName: string;
  teacherIsVerified: boolean;
  totalTests: number;
  freeTestsCount: number;
  questionCount: number;
  rating: number | null;
  price: ItemPriceProps;
};

export type OutputType = {
  /* "exam": series listed under the story's own exam. "body": series matched through its conducting body or CBSE. */
  match: "exam" | "body" | null;
  /* The exam's name, or the conducting body's acronym. */
  label: string;
  viewAllHref: string;
  total: number;
  tests: ExamNewsMockTest[];
};

export const examNewsMockTestsKey = (slug: string) => ["exam-news", "mock-tests", slug] as const;

export async function getExamNewsMockTests(input: InputType): Promise<OutputType> {
  const response = await fetch(`/_api/exam-news/mock-tests?${new URLSearchParams(input).toString()}`);
  if (!response.ok) throw new Error("Could not load mock tests");
  return superjson.parse<OutputType>(await response.text());
}