import { z } from "zod";
import superjson from "superjson";
import { ContentTypeArrayValues } from "../../../helpers/schema";

export const ContentReviewSortValues = ["title", "teacher", "status", "createdAt"] as const;
export type ContentReviewSortBy = (typeof ContentReviewSortValues)[number];

export const schema = z.object({
  status: z.enum(["pending", "senior_review", "approved", "rejected"]).optional(),
  contentType: z.enum(ContentTypeArrayValues).optional(),
  search: z.string().optional(),
  sortBy: z.enum(ContentReviewSortValues).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
  page: z.number().int().positive().optional(),
  limit: z.number().int().positive().optional(),
});

export type InputType = z.infer<typeof schema>;

export type MockTestMeta = {
  type: "mock_test";
  totalTests: number;
  totalQuestions: number;
  price: string;
  examName: string | null;
  isFree: boolean;
  rating: string | null;
  reviewsCount: number;
  studentsEnrolled: number;
  description: string | null;
  thumbnailUrl: string | null;
  language: string | null;
  discountPrice: string | null;
  freeTestsCount: number;
  /** Mutually exclusive buckets - every question falls into exactly one, in this priority: bank, AI, MCP, then manual. */
  aiQuestionsCount: number;
  manualQuestionsCount: number;
  questionBankCount: number;
  mcpQuestionsCount: number;
  totalOrders: number;
};

export type CourseMeta = {
  type: "course";
  sectionsCount: number;
  lessonsCount: number;
  price: string;
  discountPrice: string | null;
  level: string;
  estimatedDurationMinutes: number | null;
  description: string | null;
  thumbnailUrl: string | null;
  language: string | null;
  totalPurchases: number;
  rating: string | null;
  reviewsCount: number;
};

export type DigitalProductMeta = {
  type: "digital_product";
  pageCount: number | null;
  price: string;
  discountPrice: string | null;
  category: string | null;
  fileSizeBytes: string | null;
  pdfUrl: string | null;
  description: string | null;
  thumbnailUrl: string | null;
  language: string | null;
  totalPurchases: number;
  rating: string | null;
  reviewsCount: number;
  previewPages: number | null;
  /** Files in the note, and how many of them offer a free preview. */
  filesCount: number;
  previewFilesCount: number;
  /** Total free pages across the files with a free preview. */
  previewPagesTotal: number;
  /** The teacher lets buyers download the note's PDFs. */
  allowDownload: boolean;
};

export type CourseBundleMeta = {
  type: "course_bundle";
  itemsCount: number;
  price: string;
  originalPrice: string;
  discountPercentage: string | null;
  description: string | null;
  thumbnailUrl: string | null;
};

export type LiveTestMeta = {
  type: "live_test";
  startTime: Date | null;
  endTime: Date;
  maxSeats: number;
  price: string;
  discountPrice: string | null;
  isFree: boolean;
  totalPrizePool: string;
  hasPrizes: boolean;
  enrolledCount: number;
  description: string | null;
  thumbnailUrl: string | null;
};

export type ContentMeta =
  | MockTestMeta
  | CourseMeta
  | DigitalProductMeta
  | CourseBundleMeta
  | LiveTestMeta;

export type ContentReviewAdminView = {
  id: number;
  contentType: string;
  contentId: number;
  contentTitle: string;
  teacherName: string;
  teacherEmail: string;
  teacherId: number;
  status: string;
  adminNotes: string | null;
  reviewedAt: Date | null;
  /** Full name of the admin who approved or rejected it; null for reviews decided before this was recorded. */
  reviewedByName: string | null;
  createdAt: Date;
  /** An open review of a live unlisted item, asking to be listed publicly. */
  publicRequest: boolean;
  /** An open review of an unlisted item that is not live yet; approving puts it live as unlisted, not listed. */
  unlistedRequest: boolean;
  contentMeta: ContentMeta | null;
  // Every exam the item is listed under, primary first. Empty for bundles.
  exams: { examId: number | null; examName: string }[];
  // The bonus the teacher claimed with this submission, if any.
  bonusClaim: { id: number; amount: number; status: string; campaignTitle: string } | null;
};

export type OutputType = {
  reviews: ContentReviewAdminView[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
};

export const getAdminContentReviews = async (
  params: InputType = {},
  init?: RequestInit
): Promise<OutputType> => {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  if (params.contentType) query.set("contentType", params.contentType);
  if (params.search) query.set("search", params.search);
  if (params.sortBy) query.set("sortBy", params.sortBy);
  if (params.sortOrder) query.set("sortOrder", params.sortOrder);
  if (params.page) query.set("page", params.page.toString());
  if (params.limit) query.set("limit", params.limit.toString());

  const result = await fetch(
    `/_api/admin/content-reviews/list?${query.toString()}`,
    {
      method: "GET",
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    }
  );

  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }

  return superjson.parse<OutputType>(await result.text());
};