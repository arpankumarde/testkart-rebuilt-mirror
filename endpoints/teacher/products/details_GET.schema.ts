import { z } from "zod";
import superjson from "superjson";
import { Selectable } from "kysely";
import { DigitalProducts } from "../../../helpers/schema";
import type {
  DigitalProductFileItem,
  DigitalProductSectionItem,
  DigitalProductTextItem,
} from "../../../helpers/digitalProductFileTypes";
import type { ContentExam } from "../../../helpers/contentExams";

export const schema = z.object({
  id: z.number().int().positive(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = Omit<Selectable<DigitalProducts>, "price" | "discountPrice" | "rating" | "fileSizeBytes"> & {
  price: number;
  /** As stored, so the form shows what the teacher entered. */
  discountPrice: number | null;
  rating: number | null;
  fileSizeBytes: number | null;
  files: DigitalProductFileItem[];
  /** Chapters in order. Empty for notes saved before chapters existed. */
  sections: DigitalProductSectionItem[];
  texts: DigitalProductTextItem[];
  /** Every exam the product is listed under, primary first. */
  exams: ContentExam[];
  /** Submitted for publishing and waiting on admin approval. */
  inReview?: boolean;
};

export const getTeacherProductDetails = async (
  params: InputType,
  init?: RequestInit
): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/products/details?id=${params.id}`, {
    method: "GET",
    // A teacher can open this page seconds after creating/editing the
    // product — never let the browser/CDN serve a cached GET response here.
    cache: "no-store",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(
      await result.text()
    );
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};