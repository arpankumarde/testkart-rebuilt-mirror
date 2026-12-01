import { sql, type RawBuilder } from "kysely";
import { db } from "./db";
import { effectiveFollowerCountSql } from "./teacherFollowerCount";
import type { SearchTeacherItem } from "../endpoints/homepage/search_GET.schema";

// Any active teacher with a profile link is searchable by name. Do not require
// published content or followers here. `teaching` (the web search page's tutor
// intent) also finds teachers by what they teach; verified teachers still list first.
export async function searchTeachers({
  q,
  limit,
  offset = 0,
  teaching,
}: {
  q: string;
  limit: number;
  offset?: number;
  teaching?: RawBuilder<boolean>;
}): Promise<{ teachers: SearchTeacherItem[]; total: number }> {
  const namePattern = `%${q}%`;
  const matches = db
    .selectFrom("teachers")
    .where("teachers.isActive", "=", true)
    .where("teachers.slug", "is not", null)
    .where((eb) =>
      teaching
        ? eb.or([eb("teachers.displayName", "ilike", namePattern), teaching])
        : eb("teachers.displayName", "ilike", namePattern)
    );

  let listed = matches
    .select([
      "teachers.id",
      "teachers.displayName",
      "teachers.avatarUrl",
      "teachers.slug",
      "teachers.isVerified",
    ])
    .select(() => [
      sql<number>`(SELECT COUNT(*) FROM mock_tests WHERE mock_tests.teacher_id = teachers.id AND mock_tests.is_published = true AND mock_tests.visibility = 'public')`.as("testCount"),
      sql<number>`(SELECT COUNT(*) FROM courses WHERE courses.teacher_id = teachers.id AND courses.status = 'published' AND courses.visibility = 'public')`.as("courseCount"),
      sql<number>`(SELECT COUNT(DISTINCT me.student_id) FROM mock_test_enrollments me INNER JOIN mock_tests mt ON mt.id = me.mock_test_id WHERE mt.teacher_id = teachers.id)`.as("studentCount"),
      sql<number>`(
        (SELECT COUNT(*) FROM mock_tests WHERE mock_tests.teacher_id = teachers.id AND mock_tests.is_published = true AND mock_tests.deleted_at IS NULL AND mock_tests.visibility = 'public')
        + (SELECT COUNT(*) FROM courses WHERE courses.teacher_id = teachers.id AND courses.status = 'published' AND courses.visibility = 'public')
        + (SELECT COUNT(*) FROM digital_products WHERE digital_products.teacher_id = teachers.id AND digital_products.status = 'published' AND digital_products.visibility = 'public')
      )`.as("resourceCount"),
      effectiveFollowerCountSql("teachers").as("followerCount"),
    ])
    .orderBy(sql`coalesce(teachers.is_verified, false)`, "desc");
  if (teaching) {
    // Within each half, whole-word name matches come next: "neet" should not lift a teacher named Neetu.
    const nameWord = `(^|[^[:alnum:]])${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^[:alnum:]])`;
    listed = listed.orderBy(sql`teachers.display_name ~* ${nameWord}`, "desc");
  }

  const [rows, count] = await Promise.all([
    listed
      .orderBy("studentCount", "desc")
      // Most teachers tie on students, so these keep pages stable and put name-prefix matches first.
      .orderBy(sql`teachers.display_name ILIKE ${`${q}%`}`, "desc")
      .orderBy(sql`LOWER(teachers.display_name)`, "asc")
      .orderBy("teachers.id", "asc")
      .limit(limit)
      .offset(offset)
      .execute(),
    matches
      .select((eb) => eb.fn.countAll<string>().as("total"))
      .executeTakeFirstOrThrow(),
  ]);

  return {
    teachers: rows.map((t) => ({
      id: t.id,
      displayName: t.displayName,
      avatarUrl: t.avatarUrl ?? null,
      slug: t.slug!,
      isVerified: t.isVerified,
      testCount: Number(t.testCount ?? 0),
      courseCount: Number(t.courseCount ?? 0),
      studentCount: Number(t.studentCount ?? 0),
      resourceCount: Number(t.resourceCount ?? 0),
      followerCount: Number(t.followerCount ?? 0),
    })),
    total: Number(count.total),
  };
}
