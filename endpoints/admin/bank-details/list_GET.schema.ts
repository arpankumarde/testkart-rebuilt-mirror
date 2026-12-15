import { z } from "zod";
import superjson from "superjson";
import { type Selectable } from "kysely";
import { type TeacherBankDetails, BankVerificationStatusArrayValues } from "../../../helpers/schema";
import type { TeacherKycCheckSummary } from "../../../helpers/verifyTeacherKyc";

export const BankDetailsVerificationStatusFilterArray = ["all", ...BankVerificationStatusArrayValues] as const;
export const TeacherBankDetailsSortColumns = ["name", "bank", "status", "submitted"] as const;
export type TeacherBankDetailsSortColumn = (typeof TeacherBankDetailsSortColumns)[number];

export const schema = z.object({
  search: z.string().optional(),
  page: z.number().int().positive().optional(),
  limit: z.number().int().positive().optional(),
  status: z.enum(BankDetailsVerificationStatusFilterArray).optional(),
  sortBy: z.enum(TeacherBankDetailsSortColumns).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
});

export type InputType = z.infer<typeof schema>;

export type BankDetailsAdminView = Selectable<TeacherBankDetails> & {
  teacherName: string;
  teacherEmail: string;
  kycChecks: TeacherKycCheckSummary;
};

export type OutputType = {
  bankDetails: BankDetailsAdminView[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
};

export const getAdminBankDetailsList = async (
  params: InputType = {},
  init?: RequestInit
): Promise<OutputType> => {
  const queryParams = new URLSearchParams();
  if (params.search) queryParams.set("search", params.search);
  if (params.page) queryParams.set("page", params.page.toString());
  if (params.limit) queryParams.set("limit", params.limit.toString());
  if (params.status) queryParams.set("status", params.status);
  if (params.sortBy) queryParams.set("sortBy", params.sortBy);
  if (params.sortOrder) queryParams.set("sortOrder", params.sortOrder);

  const result = await fetch(`/_api/admin/bank-details/list?${queryParams.toString()}`, {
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