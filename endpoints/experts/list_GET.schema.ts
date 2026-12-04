import { z } from "zod";
import superjson from "superjson";

export const SORT_VALUES = ["recommended", "price_asc", "price_desc", "rating"] as const;
export type ExpertSortValue = (typeof SORT_VALUES)[number];

export const schema = z.object({
  search: z.string().trim().max(200).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  verifiedOnly: z.coerce.boolean().optional(),
  /** One subject or exam label, matched case-insensitively against expertise areas and teaching categories. */
  subject: z.string().trim().max(120).optional(),
  /** Comma-separated language names; a tutor matches when they speak any of them. */
  languages: z.string().trim().max(200).optional(),
  minExperience: z.coerce.number().int().min(0).max(60).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  /** Shuffle seed for the Recommended sort. The same seed always gives the same order, so pages line up. */
  seed: z.coerce.number().int().min(0).max(2147483647).optional(),
  sortBy: z.enum(SORT_VALUES).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(48).optional(),
});
export type InputType = z.infer<typeof schema>;

export type ExpertListItem = {
  id: number;
  slug: string;
  displayName: string;
  avatarUrl: string | null;
  tagline: string | null;
  bio: string | null;
  location: string | null;
  academyName: string | null;
  isVerified: boolean;
  yearsOfExperience: number | null;
  expertiseAreas: string[];
  teachingCategories: string[];
  languages: string[];
  mentorshipEnabled: boolean;
  /** Price in INR for a full session (50 min) 1:1 class, when the teacher has 1:1 enabled. */
  priceFull: number | null;
  /** Price in INR for a full session trial class, when the teacher has 1:1 enabled. */
  trialPriceFull: number | null;
  /** Cheapest trial class in INR (the lower of the short and full session trial prices), when 1:1 is enabled. */
  trialFrom: number | null;
  rating: number | null;
  reviewsCount: number;
  /** Mock test enrolments; the web card no longer shows it, the mobile app still reads it. */
  studentsCount: number;
  followerCount: number;
  /** Completed 1:1 sessions plus completed group lessons. */
  lessonsCount: number;
};

export type ExpertLanguageOption = {
  label: string;
  /** Bookable tutors who speak it. */
  count: number;
};

export type OutputType = {
  teachers: ExpertListItem[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
  priceBounds: { min: number; max: number };
  /** Languages spoken by bookable tutors, most common first, for the language filter. */
  languageOptions: ExpertLanguageOption[];
};

export const getExpertsList = async (input: InputType, init?: RequestInit): Promise<OutputType> => {
  const params = new URLSearchParams();
  if (input.search) params.set("search", input.search);
  if (input.minPrice != null) params.set("minPrice", String(input.minPrice));
  if (input.maxPrice != null) params.set("maxPrice", String(input.maxPrice));
  if (input.verifiedOnly) params.set("verifiedOnly", "true");
  if (input.subject) params.set("subject", input.subject);
  if (input.languages) params.set("languages", input.languages);
  if (input.minExperience != null) params.set("minExperience", String(input.minExperience));
  if (input.minRating != null) params.set("minRating", String(input.minRating));
  if (input.seed != null) params.set("seed", String(input.seed));
  if (input.sortBy) params.set("sortBy", input.sortBy);
  if (input.page) params.set("page", String(input.page));
  if (input.limit) params.set("limit", String(input.limit));
  const result = await fetch(`/_api/experts/list?${params.toString()}`, {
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
