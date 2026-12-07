import { z } from "zod";
import superjson from "superjson";
import type { BusinessApplicationSnapshot, BusinessApplicationStatus } from "../../../helpers/businessApplication";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type AdminBusinessApplication = {
  id: number;
  teacherId: number;
  teacherName: string | null;
  teacherEmail: string | null;
  status: BusinessApplicationStatus;
  note: string | null;
  adminNote: string | null;
  snapshot: BusinessApplicationSnapshot;
  createdAt: Date;
  reviewedAt: Date | null;
  plan: { id: number; price: number; billingCycle: string; durationDays: number; platformFeePercentage: number } | null;
  /** True once the teacher has paid for the offered plan and it is running. */
  planActive: boolean;
};

export type OutputType = { applications: AdminBusinessApplication[] };

export const getAdminBusinessApplications = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/business-applications/list`, {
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