import { hasCourseDescription } from "./courseDraft";
import { itemLanguages } from "./itemLanguages";
import type { CampaignContentType } from "./teacherCampaignRules";

/*
 * The product details a test series or course needs before it can claim a bonus:
 * every field its details form asks for, does not mark optional and can leave
 * empty. Price is not listed because 0 means free on both forms. Text filled in
 * for the teacher when a draft is created does not count. Shared by the server
 * check and the teacher screens, so no database access here.
 */

/** Named after the form fields, so a link can open the form on the right one. */
export type ProductDetailKey = "title" | "examNames" | "languages" | "description" | "cover";

export type MissingProductDetail = { key: ProductDetailKey; label: string };

export type ProductDetails = {
  title: string;
  description: string | null;
  languages: readonly string[] | null;
  language: string | null;
  /** Test series only. */
  examNames?: readonly string[];
  /** Courses only: a cover image or an intro video. */
  hasCover?: boolean;
};

const MIN_TITLE_CHARS = 3;
const MIN_BIO_CHARS = 10;

/** Written by teacher/tests/create-with-items when the teacher gives no description. */
const PLACEHOLDER_BIO = "draft test package";
const PLACEHOLDER_EXAM = "unspecified";

export const hasSeriesBio = (text: string | null | undefined): boolean => {
  const bio = (text ?? "").trim();
  return bio.length >= MIN_BIO_CHARS && bio.toLowerCase() !== PLACEHOLDER_BIO;
};

export const isRealExamName = (name: string): boolean => {
  const trimmed = name.trim().toLowerCase();
  return trimmed !== "" && trimmed !== PLACEHOLDER_EXAM;
};

export function missingProductDetails(type: CampaignContentType, details: ProductDetails): MissingProductDetail[] {
  const hasTitle = details.title.trim().length >= MIN_TITLE_CHARS;
  const hasLanguage = itemLanguages(details).length > 0;
  const checks: (MissingProductDetail & { done: boolean })[] =
    type === "mock_test"
      ? [
          { key: "title", label: "Title", done: hasTitle },
          { key: "examNames", label: "Exam", done: (details.examNames ?? []).some(isRealExamName) },
          { key: "languages", label: "Language", done: hasLanguage },
          { key: "description", label: "Short bio", done: hasSeriesBio(details.description) },
        ]
      : [
          { key: "title", label: "Title", done: hasTitle },
          { key: "description", label: "Description", done: hasCourseDescription(details.description) },
          { key: "cover", label: "Cover image or intro video", done: Boolean(details.hasCover) },
          { key: "languages", label: "Language", done: hasLanguage },
        ];
  return checks.filter((check) => !check.done).map(({ key, label }) => ({ key, label }));
}

/** "exam, language and short bio" */
export const missingDetailsList = (missing: readonly MissingProductDetail[]): string => {
  const names = missing.map(({ label }) => label.charAt(0).toLowerCase() + label.slice(1));
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
};

export const missingDetailsReason = (missing: readonly MissingProductDetail[]): string =>
  `Complete the product details before claiming the bonus. Still needed: ${missingDetailsList(missing)}.`;

/** The details form of an item, opened on one field where the form supports it. */
export const productDetailsHref = (type: CampaignContentType, id: number, key?: ProductDetailKey): string =>
  type === "mock_test"
    ? `/teacher/create-test/basic-info?testId=${id}${key ? `&focus=${key}` : ""}`
    : `/teacher/courses/${id}/edit?tab=details`;