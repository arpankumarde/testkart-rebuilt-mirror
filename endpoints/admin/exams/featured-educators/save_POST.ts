import superjson from "superjson";
import { db } from "../../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../../helpers/getAdminSession";
import {
  FEATURED_EDUCATORS_MAX,
  queryEligibleExamEducators,
} from "../../../../helpers/fetchExamEducatorsServer";
import { schema, type OutputType } from "./save_POST.schema";

export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);

    const input = schema.parse(superjson.parse(await request.text()));
    const teacherIds = input.teacherIds.slice(0, FEATURED_EDUCATORS_MAX);

    const exam = await db
      .selectFrom("exams")
      .select(["id", "examName", "fullName"])
      .where("id", "=", input.examId)
      .executeTakeFirst();
    if (!exam) {
      return new Response(superjson.stringify({ error: "Exam not found." }), { status: 404 });
    }

    if (teacherIds.length > 0) {
      const eligible = await queryEligibleExamEducators(exam, { teacherIds, limit: FEATURED_EDUCATORS_MAX });
      const eligibleIds = new Set(eligible.map((e) => e.id));
      if (teacherIds.some((id) => !eligibleIds.has(id))) {
        return new Response(
          superjson.stringify({
            error:
              "Only active educators with published content in this exam can be picked. Reload the list and try again.",
          }),
          { status: 400 }
        );
      }
    }

    await db.transaction().execute(async (trx) => {
      await trx.deleteFrom("examFeaturedEducators").where("examId", "=", exam.id).execute();
      if (teacherIds.length > 0) {
        await trx
          .insertInto("examFeaturedEducators")
          .values(teacherIds.map((teacherId, index) => ({ examId: exam.id, teacherId, position: index + 1 })))
          .execute();
      }
    });

    const output: OutputType = {
      selection: teacherIds.length > 0 ? "manual" : "auto",
      selectedIds: teacherIds,
    };
    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("[admin/exams/featured-educators/save_POST] Error:", error);
    const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), { status: 500 });
  }
}