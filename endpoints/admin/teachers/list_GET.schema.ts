import { z } from "zod";
import superjson from "superjson";
import type { AccountStatus } from "../../../helpers/accountStatus";
import { SIGNUP_CHANNELS, type SignupOrigin } from "../../../helpers/signupOrigin";

export const schema = z.object({
  search: z.string().optional(),
  page: z.number().int().positive().optional(),
  limit: z.number().int().positive().optional(),
  sortBy: z.enum(["name", "email", "createdAt", "testsCount", "bundlesCount", "coursesCount", "liveTestsCount", "productsCount", "totalEarnings"]).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
  /** An admin id, or "unassigned". */
  relationshipManager: z.string().optional(),
  signupChannel: z.enum(SIGNUP_CHANNELS).optional(),
});

export type InputType = z.infer<typeof schema>;

export type TeacherAdminView = {
  id: number;
  fullName: string;
  email: string;
  mobileNumber: string | null;
  academyName: string | null;
  createdAt: Date | null;
  isActive: boolean;
  accountStatus: AccountStatus;
  suspendedUntil: Date | null;
  suspensionReason: string | null;
  suspendedAt: Date | null;
  suspendedBy: string | null;
  isVerified: boolean;
  drmEnabled: boolean;
  relationshipManagerId: number | null;
  relationshipManagerName: string | null;
  testsCount: number;
  bundlesCount: number;
  coursesCount: number;
  liveTestsCount: number;
  productsCount: number;
  totalEarnings: number;
  onboardingCompleted: boolean;
  instituteType: string | null;
  location: string | null;
  bio: string | null;
  tagline: string | null;
  expertiseAreas: unknown;
  languages: unknown;
  socialLinks: unknown;
  yearsOfExperience: number | null;
  teachingCategories: unknown;
  targetExams: unknown;
  teachingExperienceLevel: string | null;
  currentOccupation: string | null;
  goals: string | null;
  discoverySource: string | null;
  schoolCollegeName: string | null;
  signupSource: string | null;
  productInterest: unknown;
  websiteUrl: string | null;
  /** Left out where the row is not a teacher account, as on the sales pages. */
  signup?: SignupOrigin | null;
};

export type OutputType = {
  teachers: TeacherAdminView[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
};

export const getAdminTeachersList = async (
  params: InputType = {},
  init?: RequestInit
): Promise<OutputType> => {
  const queryParams = new URLSearchParams();
  if (params.search) queryParams.set("search", params.search);
  if (params.page) queryParams.set("page", params.page.toString());
  if (params.limit) queryParams.set("limit", params.limit.toString());
  if (params.sortBy) queryParams.set("sortBy", params.sortBy);
  if (params.sortOrder) queryParams.set("sortOrder", params.sortOrder);
  if (params.relationshipManager) queryParams.set("relationshipManager", params.relationshipManager);
  if (params.signupChannel) queryParams.set("signupChannel", params.signupChannel);

  const result = await fetch(`/_api/admin/teachers/list?${queryParams.toString()}`, {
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