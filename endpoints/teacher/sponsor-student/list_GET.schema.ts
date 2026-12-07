import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type SponsoredEnrollment = {
  id: number;
  studentName: string;
  studentPhone: string;
  contentTitle: string;
  contentType: string;
  itemPrice: number;
  commissionAmount: number;
  paymentMethod: string;
  wasNewUser: boolean;
  enrolledAt: Date | null;
  notes: string | null;
  orderStatus: string | null;
};

export type SponsorshipAccessInfo = {
  /** False on the Free plan, or once this month's sponsorship limit is used up. */
  allowed: boolean;
  planBaseName: "Free" | "Starter" | "Individual" | "Business";
  /** Sponsorships allowed per month on the plan; null is unlimited. */
  limit?: number | null;
  usedThisMonth?: number;
  message?: string;
};

export type OutputType = {
  sponsorship: SponsorshipAccessInfo;
  sponsoredEnrollments: SponsoredEnrollment[];
};

export const getSponsoredEnrollmentsList = async (
  init?: RequestInit
): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/sponsor-student/list`, {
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