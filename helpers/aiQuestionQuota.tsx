import {istStart} from "./istReporting";
import { Kysely, Transaction, sql } from "kysely";
import { db } from "./db";
import { DB } from "./schema";
import { getTeacherLimits } from "./teacherPlanAccess";

export { getPlanBaseName } from "./teacherPlanAccess";

/**
 * Sum of numberOfQuestions across this teacher's completed AI question
 * generations today (IST calendar day). Only "done" attempts count - a
 * failed or still-pending call never consumed quota.
 */
async function getQuestionsGeneratedToday(
  teacherId: number,
  trx?: Transaction<DB> | Kysely<DB>
): Promise<number> {
  const queryBuilder = trx ?? db;
  const startOfDay = istStart(new Date());

  const result = await queryBuilder
    .selectFrom("aiGenerationLogs")
    .select(
      sql<string>`COALESCE(SUM((request_meta->>'numberOfQuestions')::int), 0)`.as("total")
    )
    .where("teacherId", "=", teacherId)
    .where("feature", "=", "question_generation")
    .where("status", "=", "done")
    .where("createdAt", ">=", startOfDay)
    .where("createdAt", "<", istStart(startOfDay,1))
    .executeTakeFirst();

  return Number(result?.total ?? 0);
}

export type AiQuestionQuotaCheck = {
  allowed: boolean;
  limit: number | null; // null = unlimited
  usedToday: number;
  remainingToday: number | null; // null = unlimited
  planBaseName: string;
};

/**
 * Checks whether a teacher can generate `requestedCount` more AI questions
 * today under their daily cap (the plan's, or an admin override). Call this
 * BEFORE paying for the AI API call, so a request that would exceed the cap
 * never reaches the provider.
 */
export async function checkAiQuestionQuota(
  teacherId: number,
  requestedCount: number,
  trx?: Transaction<DB> | Kysely<DB>
): Promise<AiQuestionQuotaCheck> {
  const { planBaseName, limits } = await getTeacherLimits(teacherId, trx);
  const limit = limits.aiQuestionsPerDay;

  const usedToday = await getQuestionsGeneratedToday(teacherId, trx);

  if (limit === null) {
    return { allowed: true, limit: null, usedToday, remainingToday: null, planBaseName };
  }

  const remainingToday = Math.max(0, limit - usedToday);

  return {
    allowed: usedToday + requestedCount <= limit,
    limit,
    usedToday,
    remainingToday,
    planBaseName,
  };
}
