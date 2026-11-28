import { sql, type Kysely } from "kysely";
import { db } from "./db";
import type { DB } from "./schema";

/**
 * The one place that decides a teacher's public follower count. An admin can
 * set teachers.followers_count_override (admin Teachers page, Edit followers
 * count); while it is set it is shown instead of the real count. It is display
 * only: follow and unfollow keep writing teacher_follows, and the real count is
 * what the teacher's own dashboard, posts reach and admin insights show.
 *
 * Every public surface (profile header, follow response, posts tab, homepage
 * spotlight, search, tutor directory, exam Discover educators) reads the count
 * through this file, so they cannot disagree.
 */

export function resolveFollowerCount(actual: number, override: number | null | undefined): number {
  return override ?? actual;
}

/**
 * The effective count as a SQL expression, for queries that already have the
 * teachers row in scope under `teacherAlias` (e.g. "teachers" or "t").
 */
export function effectiveFollowerCountSql(teacherAlias = "teachers") {
  const id = sql.ref(`${teacherAlias}.id`);
  const override = sql.ref(`${teacherAlias}.followers_count_override`);
  return sql<string>`COALESCE(${override}::bigint, (SELECT COUNT(*) FROM teacher_follows tf_count WHERE tf_count.teacher_id = ${id}))`;
}

export type TeacherFollowerCounts = {
  actual: number;
  override: number | null;
  effective: number;
};

/** Real, override and effective counts for one teacher, or null when no such teacher. */
export async function getTeacherFollowerCounts(
  teacherId: number,
  executor: Kysely<DB> = db
): Promise<TeacherFollowerCounts | null> {
  const row = await executor
    .selectFrom("teachers")
    .select((eb) => [
      "teachers.followersCountOverride",
      eb
        .selectFrom("teacherFollows")
        .select((eb2) => eb2.fn.countAll<string>().as("count"))
        .whereRef("teacherFollows.teacherId", "=", "teachers.id")
        .as("actual"),
    ])
    .where("teachers.id", "=", teacherId)
    .executeTakeFirst();

  if (!row) return null;
  const actual = Number(row.actual ?? 0);
  const override = row.followersCountOverride ?? null;
  return { actual, override, effective: resolveFollowerCount(actual, override) };
}

/** The effective public count for one teacher; 0 when the teacher does not exist. */
export async function getEffectiveFollowerCount(teacherId: number, executor: Kysely<DB> = db): Promise<number> {
  return (await getTeacherFollowerCounts(teacherId, executor))?.effective ?? 0;
}
