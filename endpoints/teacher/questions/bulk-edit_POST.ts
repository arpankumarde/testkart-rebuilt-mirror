import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { releaseBankRowsFromSource } from "../../../helpers/releaseBankRowsFromSource";
import { syncMockTestAggregates } from "../../../helpers/syncMockTestAggregates";
import { schema, type OutputType } from "./bulk-edit_POST.schema";
import { sql } from "kysely";
import superjson from "superjson";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId } = await getServerUserSession(request);
    if (user.role !== "teacher" && user.role !== "admin") return new Response(superjson.stringify({ error: "Unauthorized" }), { status: 403 });
    const input = schema.parse(superjson.parse(await request.text()));
    if (input.action === "move" && input.targetItemId === input.sourceItemId) throw new Error("Choose another test in this series.");
    const output = await db.transaction().execute(async (trx): Promise<OutputType> => {
      const series = await trx.selectFrom("mockTests").select("id").where("id", "=", input.packageId)
        .where("teacherId", "=", effectiveTeacherId).where("deletedAt", "is", null)
        .where(eb => eb.not(eb.exists(eb.selectFrom("liveTests").select("id").whereRef("liveTests.mockTestId", "=", "mockTests.id"))))
        .forUpdate().executeTakeFirst();
      if (!series) throw new Error("This series is not eligible for bulk editing.");
      const itemIds = input.action === "move" ? [input.sourceItemId, input.targetItemId] : [input.sourceItemId];
      const items = await trx.selectFrom("mockTestItems").select(["id", "questionWiseTiming", "subjectWiseTiming"])
        .where("packageId", "=", series.id).where("id", "in", itemIds).where("deletedAt", "is", null).orderBy("id").forUpdate().execute();
      if (items.length !== itemIds.length) throw new Error("Both tests must belong to the same series and be available.");
      const attempts = await trx.selectFrom("testAttempts").select("id").where("testId", "in", itemIds).limit(1).executeTakeFirst();
      if (attempts) throw new Error("A test already has student attempts. Bulk editing would affect existing results.");
      const source = await trx.selectFrom("testItemSubjects").selectAll().where("id", "=", input.sourceSubjectId)
        .where("testItemId", "=", input.sourceItemId).forUpdate().executeTakeFirst();
      if (!source) throw new Error("Source subject not found.");
      const questions = await trx.selectFrom("testQuestions").select(["id", "orderIndex", "durationSeconds"])
        .where("testId", "=", input.sourceItemId).where("subjectId", "=", source.id).where("id", "in", input.questionIds)
        .orderBy("orderIndex").orderBy("id").forUpdate().execute();
      if (questions.length !== input.questionIds.length) throw new Error("Some selected questions have changed. Refresh and select them again.");
      const ids = questions.map(q => q.id);
      const oldAnswers = await trx.selectFrom("testAttemptAnswers").select("id").where("questionId", "in", ids).limit(1).executeTakeFirst();
      if (oldAnswers) throw new Error("Selected questions have saved student answers.");
      if (input.action === "delete") {
        await releaseBankRowsFromSource(trx, { testQuestionIds: ids });
        await trx.deleteFrom("testQuestions").where("id", "in", ids).execute();
        await syncMockTestAggregates(series.id, trx);
        return { count: ids.length };
      }
      const targetItem = items.find(item => item.id === input.targetItemId)!;
      if (targetItem.questionWiseTiming && questions.some(q => !q.durationSeconds || q.durationSeconds <= 0)) {
        throw new Error("The destination uses question-wise timing. Set a duration on each selected question before moving.");
      }
      let targetSubject = input.targetSubjectId == null ? undefined : await trx.selectFrom("testItemSubjects").selectAll()
        .where("id", "=", input.targetSubjectId).where("testItemId", "=", targetItem.id).forUpdate().executeTakeFirst();
      if (input.targetSubjectId != null && !targetSubject) throw new Error("Choose a subject in the destination test.");
      if (!targetSubject) {
        const existing = await trx.selectFrom("testItemSubjects").select("id").where("testItemId", "=", targetItem.id).limit(1).executeTakeFirst();
        if (existing) throw new Error("Choose an existing destination subject.");
        if (targetItem.subjectWiseTiming && !source.durationMinutes) throw new Error("Add a timed subject in the destination test before moving.");
        targetSubject = await trx.insertInto("testItemSubjects").values({ testItemId: targetItem.id, subjectName: source.subjectName,
          durationMinutes: targetItem.subjectWiseTiming ? source.durationMinutes : null, description: null, maxAttemptsAllowed: null, orderIndex: 0 }).returningAll().executeTakeFirstOrThrow();
      }
      const maxOrder = await trx.selectFrom("testQuestions").select(eb => eb.fn.max("orderIndex").as("maxOrder")).where("subjectId", "=", targetSubject.id).executeTakeFirst();
      const start = Number(maxOrder?.maxOrder ?? -1) + 1;
      // PostgreSQL treats untyped CASE result parameters as text. Cast each
      // result to integer before CASE resolves its common SQL type.
      const orderCase = sql<number>`case id ${sql.join(questions.map((q, index) => sql`when ${q.id} then cast(${start + index} as integer)`), sql` `)} end`;
      await trx.updateTable("testQuestions").set({ testId: targetItem.id, subjectId: targetSubject.id, sectionId: null, orderIndex: orderCase }).where("id", "in", ids).execute();
      await trx.updateTable("questionBank").set({ sourceTestItemId: targetItem.id, sourceMockTestId: series.id, subjectName: targetSubject.subjectName, updatedAt: new Date() })
        .where("teacherId", "=", effectiveTeacherId).where("sourceTestQuestionId", "in", ids).execute();
      await syncMockTestAggregates(series.id, trx);
      return { count: ids.length, targetItemId: targetItem.id, targetSubjectId: targetSubject.id };
    });
    return new Response(superjson.stringify(output), { headers: { "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Bulk question edit failed:", error);
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "Bulk question edit failed." }), { status: 400 });
  }
}