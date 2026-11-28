import { sql, type Kysely } from "kysely";
import { db } from "./db";
import { contentInExam } from "./contentExams";
import { buildTeacherSaleRowsSql } from "./teacherEarningsSql";
import { effectiveFollowerCountSql } from "./teacherFollowerCount";
import type { DB } from "./schema";
import type { ExamEducator, OutputType } from "../endpoints/exams/educators_GET.schema";

/** The most educators an exam page shows, picked by an admin or ranked automatically. */
export const FEATURED_EDUCATORS_MAX = 5;

/** Cap on the eligible teachers listed in the admin picker. */
const CANDIDATES_LIMIT = 200;

export type ExamRef = { id: number; examName: string; fullName: string | null };

type EducatorRow = {
  id: number;
  slug: string;
  displayName: string;
  avatarUrl: string | null;
  isVerified: boolean | null;
  expertiseAreas: unknown;
  followerCount: number | string;
  resourceCount: number | string;
  ratingSum: number | string | null;
  reviewsCount: number | string;
};

function pickSpecialization(value: unknown, examName: string, fullName: string | null): string | null {
  const areas = Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string" && v.trim().length > 0).map((v) => v.trim())
    : [];
  if (areas.length === 0) return null;
  const names = [examName, fullName].filter((n): n is string => !!n).map((n) => n.toLowerCase());
  return areas.find((area) => names.some((name) => area.toLowerCase().includes(name))) ?? areas[0];
}

/**
 * Eligible educators for an exam: active teachers with a profile slug
 * and published, public content listed under the exam (as its primary exam or
 * any other). Resources and rating cover the teacher's whole catalogue and use
 * the same rules as their profile page (helpers/fetchTeacherProfileServer and
 * helpers/teacherProfileStats), so the numbers agree when a student clicks through.
 *
 * Without teacherIds verified teachers come first, then the rest, each group
 * ranked as the exam's top sellers: the most paid
 * sales of the teacher's content listed under this exam (mock tests, live
 * tests, courses and study notes; the qualifying sale rows come from
 * helpers/teacherEarningsSql, and free or fully discounted orders do not
 * count), then followers (the public count, helpers/teacherFollowerCount), then the most content in this exam, then the most
 * reviews. With teacherIds only those teachers are returned, in that order,
 * and any that are no longer eligible are left out.
 */
export async function queryEligibleExamEducators(
  exam: ExamRef,
  opts: { teacherIds?: number[]; limit: number },
  executor: Kysely<DB> = db
): Promise<ExamEducator[]> {
  const examId = exam.id;
  const ids = opts.teacherIds;
  const teacherFilter = ids ? sql`AND t.id = ANY(${ids}::int[])` : sql.raw("");
  const ordering = ids
    ? sql`array_position(${ids}::int[], t.id)`
    : sql.raw(
        `t.is_verified DESC, COALESCE(es.paid_sales, 0) DESC, "followerCount" DESC, et.exam_items DESC, "reviewsCount" DESC, t.id ASC`
      );

  const result = await sql<EducatorRow>`
    WITH exam_teachers AS (
      SELECT teacher_id, SUM(n) AS exam_items FROM (
        SELECT c.teacher_id, COUNT(*) AS n FROM courses c
        WHERE c.status = 'published' AND c.visibility = 'public'
          AND ${contentInExam("course", "c.id", "c.examId", examId)}
        GROUP BY c.teacher_id
        UNION ALL
        SELECT m.teacher_id, COUNT(*) FROM mock_tests m
        WHERE m.is_published = true AND m.deleted_at IS NULL AND m.visibility = 'public'
          AND NOT EXISTS (SELECT 1 FROM live_tests lt WHERE lt.mock_test_id = m.id)
          AND ${contentInExam("mock_test", "m.id", "m.examId", examId)}
        GROUP BY m.teacher_id
        UNION ALL
        SELECT d.teacher_id, COUNT(*) FROM digital_products d
        WHERE d.status = 'published' AND d.is_published = true AND d.visibility = 'public'
          AND ${contentInExam("digital_product", "d.id", "d.examId", examId)}
        GROUP BY d.teacher_id
      ) items
      WHERE teacher_id IS NOT NULL
      GROUP BY teacher_id
    ),
    eligible AS (
      SELECT t.* FROM teachers t
      JOIN exam_teachers et ON et.teacher_id = t.id
      WHERE t.is_active = true AND t.slug IS NOT NULL AND t.slug <> ''
        ${teacherFilter}
    ),
    regular_tests AS (
      SELECT m.* FROM mock_tests m
      JOIN eligible e ON e.id = m.teacher_id
      WHERE m.is_published = true AND m.deleted_at IS NULL AND m.visibility = 'public'
        AND NOT EXISTS (SELECT 1 FROM live_tests lt WHERE lt.mock_test_id = m.id AND lt.is_active = true)
    ),
    public_courses AS (
      SELECT c.id, c.teacher_id FROM courses c
      JOIN eligible e ON e.id = c.teacher_id
      WHERE c.status = 'published' AND c.visibility = 'public'
    ),
    public_notes AS (
      SELECT d.id, d.teacher_id, d.rating FROM digital_products d
      JOIN eligible e ON e.id = d.teacher_id
      WHERE d.status = 'published' AND d.visibility = 'public'
    ),
    exam_sales AS (
      SELECT s.teacher_id, COUNT(*) AS paid_sales
      FROM ${buildTeacherSaleRowsSql()} s
      JOIN eligible e ON e.id = s.teacher_id
      WHERE s.gross > 0 AND (
        (s.kind IN ('mock_test', 'live_test') AND EXISTS (
          SELECT 1 FROM mock_tests xm WHERE xm.id = s.item_id
            AND ${contentInExam("mock_test", "xm.id", "xm.examId", examId)}
        ))
        OR (s.kind = 'course' AND EXISTS (
          SELECT 1 FROM courses xc WHERE xc.id = s.item_id
            AND ${contentInExam("course", "xc.id", "xc.examId", examId)}
        ))
        OR (s.kind = 'digital_product' AND EXISTS (
          SELECT 1 FROM digital_products xd WHERE xd.id = s.item_id
            AND ${contentInExam("digital_product", "xd.id", "xd.examId", examId)}
        ))
      )
      GROUP BY s.teacher_id
    )
    SELECT
      t.id,
      t.slug,
      t.display_name AS "displayName",
      t.avatar_url AS "avatarUrl",
      t.is_verified AS "isVerified",
      t.expertise_areas AS "expertiseAreas",
      ${effectiveFollowerCountSql("t")} AS "followerCount",
      (SELECT COUNT(*) FROM regular_tests rt WHERE rt.teacher_id = t.id)
        + (SELECT COUNT(*) FROM public_courses pc WHERE pc.teacher_id = t.id)
        + (SELECT COUNT(*) FROM public_notes pn WHERE pn.teacher_id = t.id) AS "resourceCount",
      COALESCE((
        SELECT SUM(rt.rating * rt.reviews_count) FROM regular_tests rt
        WHERE rt.teacher_id = t.id AND rt.rating IS NOT NULL AND rt.reviews_count > 0
      ), 0)
        + COALESCE((
          SELECT SUM(r.rating) FROM reviews r JOIN public_courses pc ON pc.id = r.course_id
          WHERE pc.teacher_id = t.id
        ), 0)
        + COALESCE((
          SELECT SUM(pn.rating) FROM reviews r JOIN public_notes pn ON pn.id = r.digital_product_id
          WHERE pn.teacher_id = t.id AND pn.rating IS NOT NULL
        ), 0) AS "ratingSum",
      COALESCE((
        SELECT SUM(rt.reviews_count) FROM regular_tests rt
        WHERE rt.teacher_id = t.id AND rt.rating IS NOT NULL AND rt.reviews_count > 0
      ), 0)
        + (SELECT COUNT(*) FROM reviews r JOIN public_courses pc ON pc.id = r.course_id WHERE pc.teacher_id = t.id)
        + (
          SELECT COUNT(*) FROM reviews r JOIN public_notes pn ON pn.id = r.digital_product_id
          WHERE pn.teacher_id = t.id AND pn.rating IS NOT NULL
        ) AS "reviewsCount"
    FROM eligible t
    JOIN exam_teachers et ON et.teacher_id = t.id
    LEFT JOIN exam_sales es ON es.teacher_id = t.id
    ORDER BY ${ordering}
    LIMIT ${opts.limit}
  `.execute(executor);

  return result.rows.map((row) => {
    const reviewsCount = Number(row.reviewsCount ?? 0);
    const ratingSum = Number(row.ratingSum ?? 0);
    return {
      id: row.id,
      slug: row.slug,
      displayName: row.displayName.trim(),
      avatarUrl: row.avatarUrl || null,
      isVerified: !!row.isVerified,
      specialization: pickSpecialization(row.expertiseAreas, exam.examName, exam.fullName),
      rating: reviewsCount > 0 ? Math.round((ratingSum / reviewsCount) * 10) / 10 : null,
      reviewsCount,
      followerCount: Number(row.followerCount ?? 0),
      resourceCount: Number(row.resourceCount ?? 0),
    };
  });
}

/** Every eligible educator for the exam, in automatic ranking order, for the admin picker. */
export function queryExamEducatorCandidates(exam: ExamRef): Promise<ExamEducator[]> {
  return queryEligibleExamEducators(exam, { limit: CANDIDATES_LIMIT });
}

/** The admin's saved picks for the exam, in display order. */
export async function fetchFeaturedEducatorIds(examId: number, executor: Kysely<DB> = db): Promise<number[]> {
  const rows = await executor
    .selectFrom("examFeaturedEducators")
    .select("teacherId")
    .where("examId", "=", examId)
    .orderBy("position", "asc")
    .execute();
  return rows.map((row) => row.teacherId);
}

/**
 * The exam hub's Discover educators: at most FEATURED_EDUCATORS_MAX cards.
 * An admin's picks (exam_featured_educators, managed from Exam content) win and
 * keep their order; picks that are no longer eligible are dropped, never padded
 * with ranked teachers. Only when no saved pick is still eligible, or none were
 * made, does the page fall back to the automatic top five: verified teachers
 * of the exam first, topped up with its other teachers.
 * Shared by endpoints/exams/educators_GET.ts and pages/exams.$examSlug.prefetch.ts.
 */
export async function fetchExamEducatorsServer(examSlug: string): Promise<OutputType> {
  const exam = await db
    .selectFrom("exams")
    .select(["id", "examName", "fullName"])
    .where("examSlug", "=", examSlug)
    .executeTakeFirst();

  if (!exam) return { educators: [], selection: "auto" };

  const pickedIds = await fetchFeaturedEducatorIds(exam.id);
  if (pickedIds.length > 0) {
    const picked = await queryEligibleExamEducators(exam, {
      teacherIds: pickedIds,
      limit: FEATURED_EDUCATORS_MAX,
    });
    if (picked.length > 0) return { educators: picked, selection: "manual" };
  }

  const educators = await queryEligibleExamEducators(exam, { limit: FEATURED_EDUCATORS_MAX });
  return { educators, selection: "auto" };
}
