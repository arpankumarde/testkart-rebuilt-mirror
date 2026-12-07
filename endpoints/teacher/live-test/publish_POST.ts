import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { schema, OutputType } from "./publish_POST.schema";
import superjson from "superjson";
import { assertTeacherCanFundPrizePool } from "../../../helpers/liveTestPrizeFunding";
import { liveTestRegistrationDeadline } from "../../../helpers/liveTestRegistration";
import {
  REVIEW_QUEUED_NOTE,
  alreadyInReviewMessage,
  hasPendingReview,
  publishSkipsReview,
  queueContentReview,
} from "../../../helpers/contentReviewQueue";
import { sendReviewChatAlert } from "../../../helpers/reviewChatAlert";
import { publishLimitRefusal } from "../../../helpers/teacherPlanAccess";

export async function handle(request: Request) {
  try {
    const { user, effectiveTeacherId, teacherRole } = await getServerUserSession(request);
    if (user.role !== "teacher" && user.role !== "admin") {
      return new Response(superjson.stringify({ error: "Unauthorized" }), { status: 403 });
    }

    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    const liveTest = await db
      .selectFrom("liveTests")
      .selectAll()
      .where("id", "=", input.liveTestId)
      .executeTakeFirst();

    if (!liveTest) {
      return new Response(superjson.stringify({ error: "Live test not found" }), { status: 404 });
    }

    if (liveTest.teacherId !== effectiveTeacherId && user.role !== "admin") {
      return new Response(superjson.stringify({ error: "You do not own this live test" }), { status: 403 });
    }

    // Publishing commits the prize pool against the owner's earnings.
    if (teacherRole === "manager" && liveTest.hasPrizes) {
      return new Response(
        superjson.stringify({ error: "Only the account owner can publish a live test with prize money." }),
        { status: 403 }
      );
    }

    if (liveTest.isActive) {
      return new Response(superjson.stringify({ error: "This live test is already published." }), { status: 400 });
    }

    const unlisted = liveTest.visibility === "unlisted";
    const needsReview = !publishSkipsReview(user.role, liveTest.visibility);
    if (user.role !== "admin" && (await hasPendingReview(db, "live_test", liveTest.id))) {
      return new Response(superjson.stringify({ error: alreadyInReviewMessage("live test") }), { status: 400 });
    }

    const capRefusal = await publishLimitRefusal(liveTest.teacherId, "testSeries", user.role);
    if (capRefusal) {
      return new Response(superjson.stringify({ error: capRefusal }), { status: 403 });
    }

    const now = new Date();
    const registrationDeadline = liveTestRegistrationDeadline(liveTest);
    if (
      (registrationDeadline && registrationDeadline < now) ||
      (liveTest.startTime && new Date(liveTest.startTime) < now) ||
      new Date(liveTest.endTime) < now
    ) {
      return new Response(
        superjson.stringify({
          error: "Cannot publish a test with a registration deadline, start time, or end time in the past.",
        }),
        { status: 400 }
      );
    }

    const questionCountResult = await db
      .selectFrom("mockTestItems")
      .innerJoin("testItemSubjects", "testItemSubjects.testItemId", "mockTestItems.id")
      .innerJoin("testQuestions", "testQuestions.subjectId", "testItemSubjects.id")
      .select(db.fn.count("testQuestions.id").as("count"))
      .where("mockTestItems.packageId", "=", liveTest.mockTestId)
      .executeTakeFirst();

    const totalQuestions = Number(questionCountResult?.count ?? 0);

    if (totalQuestions === 0) {
      return new Response(
        superjson.stringify({
          error: "Cannot publish a test with no questions. Please add at least one question.",
        }),
        { status: 400 }
      );
    }

    // A free test's prize pool comes out of the teacher's wallet, so check the
    // balance covers it under the wallet lock. Approval checks it again.
    await db.transaction().execute(async (trx) => {
      await assertTeacherCanFundPrizePool(trx, liveTest);

      if (needsReview) {
        await queueContentReview(trx, { contentType: "live_test", contentId: liveTest.id, teacherId: liveTest.teacherId });
        return;
      }

      await trx
        .updateTable("liveTests")
        .set({
          isActive: true,
        })
        .where("id", "=", liveTest.id)
        .execute();
    });

    console.log(
      `Live test ${liveTest.id} ${needsReview ? `submitted for review by teacher ${liveTest.teacherId}` : `published${unlisted ? " as unlisted" : ""} without review by ${user.role} ${user.id}`}`
    );

    if (needsReview) {
      await sendReviewChatAlert([{ contentType: "live_test", contentId: liveTest.id, teacherId: liveTest.teacherId }]);
    }

    const output: OutputType = {
      success: true,
      published: !needsReview,
      message: needsReview
        ? `Your live test has been submitted for review. ${REVIEW_QUEUED_NOTE}`
        : unlisted
          ? "Your live test is live as unlisted. Anyone with its link can register; it stays out of search and listings."
          : "Your live test is live. Students can find it and register now.",
    };

    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("Error publishing live test:", error);
    if (error instanceof Error) {
      return new Response(superjson.stringify({ error: error.message }), { status: 400 });
    }
    return new Response(superjson.stringify({ error: "An unknown error occurred" }), { status: 500 });
  }
}