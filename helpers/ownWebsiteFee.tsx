import { db } from "./db";
import type { Transaction, Kysely } from "kysely";
import type { DB } from "./schema";
import { getEducationFeeAgreementView } from "./educationFeeAgreementView";
import { getTeacherPlanBaseName } from "./teacherPlanAccess";
import { yearlyPlan } from "./yearlyTeacherCatalogue";

/**
 * The rate for sales on the teacher's own website: their active agreement's website rate, else the
 * Business plan's. Null on any other plan, where the marketplace fee applies.
 */
export async function getOwnWebsiteFee(teacherId: number, query: Transaction<DB> | Kysely<DB> = db): Promise<number | null> {
  const agreement = await getEducationFeeAgreementView(teacherId, query);
  if (agreement?.status === "active" && agreement.websiteAppRate != null) return agreement.websiteAppRate;
  if (await getTeacherPlanBaseName(teacherId, query) !== "Business") return null;
  return yearlyPlan("Business")?.brandedFee ?? null;
}
