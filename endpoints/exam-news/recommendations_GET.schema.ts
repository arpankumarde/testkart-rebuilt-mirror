import { z } from "zod";
import superjson from "superjson";
import type { ItemPriceProps } from "../../helpers/homepageItemUtils";

export const schema = z.object({ exam: z.string().trim().min(1).max(200) });
export type InputType = z.infer<typeof schema>;
export type RecommendedProduct = {
  id: number;
  kind: "course" | "test" | "notes";
  title: string;
  href: string;
  thumbnailUrl: string | null;
  teacherName: string;
  price: ItemPriceProps;
};
export type OutputType = { exam: string; products: RecommendedProduct[] };

export const examNewsRecommendationsKey = (exam: string) => ["exam-news", "recommendations", exam] as const;

export async function getExamNewsRecommendations(input: InputType): Promise<OutputType> {
  const response = await fetch(`/_api/exam-news/recommendations?${new URLSearchParams(input).toString()}`);
  if (!response.ok) throw new Error("Could not load exam recommendations");
  return superjson.parse<OutputType>(await response.text());
}