import { db } from "./db";
import { PLAN_LIMITS } from "./planLimits";
import { getPlanUsage } from "./planUsage";
import { getTeacherLimits } from "./teacherPlanAccess";
import { checkAiQuestionQuota } from "./aiQuestionQuota";
import type { OutputType } from "../endpoints/admin/teachers/plan-limits_GET.schema";

/** A teacher's plan limits, admin overrides, effective limits and current usage, or null if no such teacher. */
export async function loadAdminTeacherPlanLimits(teacherId: number): Promise<OutputType | null> {
  const teacher = await db.selectFrom("teachers").select("id").where("id", "=", teacherId).executeTakeFirst();
  if (!teacher) return null;

  const [{ planBaseName, limits, overrides }, usage, ai, row] = await Promise.all([
    getTeacherLimits(teacherId),
    getPlanUsage(teacherId),
    checkAiQuestionQuota(teacherId, 0),
    db
      .selectFrom("teacherLimitOverrides")
      .select(["note", "updatedAt"])
      .where("teacherId", "=", teacherId)
      .executeTakeFirst(),
  ]);

  return {
    teacherId,
    planBaseName,
    planLimits: PLAN_LIMITS[planBaseName],
    overrides,
    effective: limits,
    usage: { ...usage, aiQuestionsToday: ai.usedToday },
    note: row?.note ?? null,
    updatedAt: row?.updatedAt ?? null,
  };
}