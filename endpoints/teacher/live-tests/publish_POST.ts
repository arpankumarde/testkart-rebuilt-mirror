import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { schema, OutputType } from "./publish_POST.schema";
import superjson from "superjson";
import { Transaction } from "kysely";
import { liveTestRegistrationDeadline } from "../../../helpers/liveTestRegistration";
import { DB } from "../../../helpers/schema";
import { assertTeacherCanFundPrizePool } from "../../../helpers/liveTestPrizeFunding";
import {
  REVIEW_QUEUED_NOTE,
  alreadyInReviewMessage,
  hasPendingReview,
  publishSkipsReview,
  queueContentReview,
} from "../../../helpers/contentReviewQueue";
import { sendReviewChatAlert, type QueuedReview } from "../../../helpers/reviewChatAlert";
import { publishLimitRefusal } from "../../../helpers/teacherPlanAccess";

async function validateTestContent(testId: number, trx: Transaction<DB>) {
  // Check for at least one test item
  const testItems = await trx
    .selectFrom("mockTestItems")
    .select("id")
    .where("packageId", "=", testId)
    .execute();

  if (testItems.length === 0) {
    throw new Error("The test must contain at least one test item (e.g., a section or paper) before publishing.");
  }

  // Check each item has questions
  for (const item of testItems) {
    const questionCountResult = await trx
      .selectFrom("testQuestions")
      .select((eb) => eb.fn.count<string>("id").as("count"))
      .where("testId", "=", item.id)
      .executeTakeFirst();

    const questionCount = parseInt(questionCountResult?.count ?? "0", 10);

    if (questionCount === 0) {
      throw new Error(`Test item ID ${item.id} must have at least one question before publishing.`);
    }
  }
}

export async function handle(request: Request) {
  try {
    const { user, effectiveTeacherId, teacherRole } = await getServerUserSession(request);
    if (user.role !== "teacher" && user.role !== "admin") {
      return new Response(
        superjson.stringify({ error: "Unauthorized" }),
        { status: 403 }
      );
    }

    const json = superjson.parse(await request.text());
    const input = schema.parse(json);
    const { testId } = input;
    let needsReview = true;
    let unlisted = false;
    let queued: QueuedReview | null = null;

    // Run all validations and publish (or queue for review) in a transaction
    await db.transaction().execute(async (trx) => {
      // 1. Find the live test and its associated mock test
      const liveTest = await trx
        .selectFrom("liveTests")
        .innerJoin("mockTests", "liveTests.mockTestId", "mockTests.id")
        .selectAll("liveTests")
        .select(["mockTests.isPublished"])
        .where("liveTests.mockTestId", "=", testId)
        .executeTakeFirst();

      // 2. Check if live test exists
      if (!liveTest) {
        throw new Error("Live test not found.");
      }

      // Authorization check
      if (user.role !== "admin" && liveTest.teacherId !== effectiveTeacherId) {
        throw new Error("You are not authorized to publish this live test.");
      }

      // Publishing commits the prize pool against the owner's earnings.
      if (teacherRole === "manager" && liveTest.hasPrizes) {
        throw new Error("You are not authorized to publish a live test with prize money. Ask the account owner to publish it.");
      }

      // 3. Idempotency check
      if (liveTest.isPublished && liveTest.isActive) {
        throw new Error("Live test is already published.");
      }

      unlisted = liveTest.visibility === "unlisted";
      needsReview = !publishSkipsReview(user.role, liveTest.visibility);
      if (user.role !== "admin" && (await hasPendingReview(trx, "live_test", liveTest.id))) {
        throw new Error(alreadyInReviewMessage("live test"));
      }

      if (!liveTest.isActive) {
        const capRefusal = await publishLimitRefusal(liveTest.teacherId, "testSeries", user.role, trx);
        if (capRefusal) throw new Error(capRefusal);
      }

      // 4. Validate schedule
      const now = new Date();
      // A deadline saved before the start no longer applies, so it does not block publishing.
      const registrationDeadline = liveTestRegistrationDeadline(liveTest);
      if (registrationDeadline && registrationDeadline <= now) {
        throw new Error("Cannot publish a live test whose registration deadline has already passed.");
      }
      if (liveTest.startTime && liveTest.startTime >= liveTest.endTime) {
        throw new Error("Start time must be before the end time.");
      }

      // 5. Content validation
      await validateTestContent(testId, trx);

      // 6. A free test's prize pool is paid from the teacher's wallet
      await assertTeacherCanFundPrizePool(trx, liveTest);

      // 7. Queue a public test for review, or publish an unlisted one (or an admin's) directly
      if (needsReview) {
        queued = { contentType: "live_test", contentId: liveTest.id, teacherId: liveTest.teacherId };
        await queueContentReview(trx, queued);
        console.log(`Live test (mockTestId: ${testId}) submitted for review by teacher ${liveTest.teacherId}`);
        return;
      }

      await trx
        .updateTable("liveTests")
        .set({
          isActive: true,
        })
        .where("mockTestId", "=", testId)
        .execute();

      console.log(`Live test (mockTestId: ${testId}) published${unlisted ? " as unlisted" : ""} without review by ${user.role} ${user.id}`);
    });

    if (queued) await sendReviewChatAlert([queued]);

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
      let status = 400;
      if (error.message.includes("not found")) status = 404;
            if (error.message.includes("not authorized")) status = 403;

      return new Response(superjson.stringify({ error: error.message }), {
        status,
      });
    }
    return new Response(
      superjson.stringify({ error: "An unknown error occurred" }),
      { status: 500 }
    );
  }
}