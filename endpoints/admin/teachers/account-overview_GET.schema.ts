import { z } from "zod";
import superjson from "superjson";
import type { AssetStorageUsage } from "../../../helpers/assetStorageUsage";
import type { describeRecordedPlanRates } from "../../../helpers/adminPlanOverview";
import type { EducationFeeAgreementView } from "../../../helpers/educationFeeAgreementView";
import type { SignupDetail } from "../../../helpers/signupOrigin";

export const schema = z.object({ teacherId: z.coerce.number().int().positive() });
export type InputType = z.infer<typeof schema>;
export type OutputType = {
  plan: { name: string; billingCycle: string | null; catalogVersion: number | null; startDate: Date | null; endDate: Date | null };
  rates: ReturnType<typeof describeRecordedPlanRates> | null;
  educationAgreement: EducationFeeAgreementView | null;
  lastRecordedSignIn: Date | null;
  lastRecordedActivity: Date | null;
  billingVerification: string | null;
  billingVisible: boolean;
  storage: AssetStorageUsage;
  signup: SignupDetail | null;
};
export async function getTeacherAccountOverview(input: InputType, init?: RequestInit): Promise<OutputType> {
  const res = await fetch("/_api/admin/teachers/account-overview?teacherId=" + input.teacherId, init);
  const data = superjson.parse<OutputType & { error?: string }>(await res.text());
  if (!res.ok) throw new Error(data.error || "Could not load account overview");
  return data;
}