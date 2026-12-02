import { z } from "zod";
import superjson from "superjson";
import { Selectable } from "kysely";
import { Courses, Teachers } from "../../helpers/schema";
import type { CourseCouponOffer } from "../../helpers/courseCouponOffer";

export const schema = z.object({
  search: z.string().optional(),
  level: z.string().optional(),
  language: z.string().optional(), // comma-separated
  priceType: z.enum(["all", "free", "paid"]).optional(),
  minPrice: z.string().optional(),
  maxPrice: z.string().optional(),
  sortBy: z.enum(["newest", "price_asc", "price_desc", "popular"]).optional(),
  page: z.string().optional(),
  limit: z.string().optional(),
  examId: z.string().optional(),
  /** "public": the CDN-cached copy. See helpers/publicEdgeCache. */
  view: z.literal("public").optional(),
});

export type InputType = z.infer<typeof schema>;

export type CourseListItem = Pick<
  Selectable<Courses>,
  | "id"
  | "slug"
  | "title"
  | "description"
  | "thumbnailUrl"
  | "thumbnailImageUrl"
  | "introVideoUrl"
  | "level"
  | "language"
  | "status"
  | "publishedAt"
  | "examId"
  | "examName"
> & {
  teacherName: Selectable<Teachers>["displayName"];
  teacherSlug: string;
  teacherIsVerified: boolean;
  enrollmentCount: number;
  price: number; // Convert from Numeric to number
  /** Valid discounted price (between 0 and price), or null. */
  discountPrice: number | null;
  views: number;
  avgRating: number | null;
  ratingsCount: number;
  teacherAvatarUrl: string | null;
  teacherTagline: string | null;
  teacherYearsOfExperience: number | null;
  /** Every language of the course; language keeps the readable summary. Absent from older builders. */
  languages?: string[];
  /** The teacher's automatic offer, priced by the server. Absent from older builders. */
  couponOffer?: CourseCouponOffer | null;
};

export type OutputType = {
  courses: CourseListItem[];
  pagination: {
    page: number;
    limit: number;
    totalCount: number;
    totalPages: number;
  };
};

export const getCoursesList = async (
  filters: InputType = {},
  init?: RequestInit
): Promise<OutputType> => {
  const params = new URLSearchParams();

  if (filters.search) params.append("search", filters.search);
  if (filters.level) params.append("level", filters.level);
  if (filters.language) params.append("language", filters.language);
  if (filters.priceType) params.append("priceType", filters.priceType);
  if (filters.minPrice) params.append("minPrice", filters.minPrice);
  if (filters.maxPrice) params.append("maxPrice", filters.maxPrice);
  if (filters.sortBy) params.append("sortBy", filters.sortBy);
  if (filters.page) params.append("page", filters.page);
  if (filters.limit) params.append("limit", filters.limit);
  if (filters.examId) params.append("examId", filters.examId);
  if (filters.view) params.append("view", filters.view);

  const queryString = params.toString();
  const url = `/_api/courses/list${queryString ? `?${queryString}` : ""}`;

  const result = await fetch(url, {
    method: "GET",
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