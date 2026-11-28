import { db } from "./db";
import { liveCourseSummaryQuery, toSummaries } from "./liveCourseData";
import { schema, type InputType, type OutputType } from "../endpoints/live-courses/list_GET.schema";

/** Published live courses still taking enrolments, soonest start first. Used by the endpoint and the /course/live prefetch. */
export async function listOpenLiveCourses(rawInput: InputType = {}): Promise<OutputType> {
  const input = schema.parse(rawInput);
  const now = new Date();

  let examId = input.examId;
  if (!examId && input.examSlug) {
    const exam = await db.selectFrom("exams").select("id").where("examSlug", "=", input.examSlug).executeTakeFirst();
    if (!exam) return { courses: [] };
    examId = exam.id;
  }

  let q = liveCourseSummaryQuery()
    .where("liveCourses.status", "=", "published")
    .where((eb) => eb.or([eb("liveCourses.registrationDeadline", "is", null), eb("liveCourses.registrationDeadline", ">", now)]))
    .where((eb) =>
      eb.exists(
        eb
          .selectFrom("groupLessons")
          .select("groupLessons.id")
          .whereRef("groupLessons.liveCourseId", "=", "liveCourses.id")
          .where("groupLessons.status", "=", "scheduled")
          .where("groupLessons.startTime", ">", now)
      )
    );
  if (examId) q = q.where("liveCourses.examId", "=", examId);
  if (input.teacherId) q = q.where("liveCourses.teacherId", "=", input.teacherId);
  if (input.q) q = q.where("liveCourses.title", "ilike", `%${input.q.replace(/[%_\\]/g, "\\$&")}%`);

  const rows = await q.orderBy("liveCourses.startsOn", "asc").limit(input.limit).execute();
  return { courses: await toSummaries(rows) };
}