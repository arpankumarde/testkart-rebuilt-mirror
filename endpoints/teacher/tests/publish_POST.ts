import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { syncMockTestAggregates } from "../../../helpers/syncMockTestAggregates";
import {
  REVIEW_QUEUED_NOTE,
  alreadyInReviewMessage,
  hasPendingReview,
  publishSkipsReview,
  queueContentReview,
} from "../../../helpers/contentReviewQueue";
import { submitForReview } from "../../../helpers/teacherCampaignSubmit";
import {
  MIN_SERIES_QUESTIONS,
  NO_TEST_AVAILABLE_MESSAGE,
  seriesQuestionsShortMessage,
} from "../../../helpers/testSeriesMinimum";
import { countSeriesQuestions, hasTestAvailableNow } from "../../../helpers/testSeriesMinimumServer";
import { publishLimitRefusal } from "../../../helpers/teacherPlanAccess";
import { schema, OutputType } from "./publish_POST.schema";
import superjson from "superjson";

export async function handle(request: Request): Promise<Response> {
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

    const test = await db
      .selectFrom("mockTests")
      .select(["teacherId", "isPublished", "isFree", "price", "title", "deletedAt", "visibility"])
      .where("id", "=", input.testId)
      .executeTakeFirst();

    if (!test) {
      return new Response(
        superjson.stringify({ error: "Test not found" }),
        { status: 404 }
      );
    }

    // A trashed series stays off the marketplace until it is restored.
    if (test.deletedAt) {
      return new Response(
        superjson.stringify({ error: "This test series is in the Trash. Restore it before publishing." }),
        { status: 400 }
      );
    }

    if (test.teacherId !== effectiveTeacherId && user.role !== "admin") {
      return new Response(
        superjson.stringify({ error: "You do not own this test" }),
        { status: 403 }
      );
    }

    if (test.isPublished) {
      return new Response(
        superjson.stringify({ error: "Test is already published" }),
        { status: 400 }
      );
    }

    // Unlisted series go live without review and cannot claim a bonus (helpers/contentReviewQueue).
    const unlisted = test.visibility === "unlisted";
    const claimsExamBonus = input.examBonusCampaignId !== undefined;
    const claimsBonus = input.claimCreatorBonus === true || claimsExamBonus;
    if (input.claimCreatorBonus === true && claimsExamBonus) {
      return new Response(
        superjson.stringify({ error: "A test series earns one bonus. Pick the Creator Bonus or an Exam Bonus." }),
        { status: 400 }
      );
    }
    if (unlisted && claimsBonus) {
      return new Response(
        superjson.stringify({
          error: `The ${claimsExamBonus ? "Exam" : "Creator"} Bonus is for public content. Make this test series public to claim it.`,
        }),
        { status: 400 }
      );
    }
    const needsReview = claimsBonus || !publishSkipsReview(user.role, test.visibility);
    if (user.role !== "admin" && (await hasPendingReview(db, "mock_test", input.testId))) {
      return new Response(
        superjson.stringify({ error: alreadyInReviewMessage("test series") }),
        { status: 400 }
      );
    }

    const capRefusal = await publishLimitRefusal(test.teacherId, "testSeries", user.role);
    if (capRefusal) {
      return new Response(superjson.stringify({ error: capRefusal }), { status: 403 });
    }

    // A live test's schedule/prize record (liveTests) is backed by its own
    // "shadow" mockTests row for shared product fields (title, description,
    // media, etc.) - that row must never be published through this generic
    // endpoint. Doing so makes it show up as an independent, purchasable
    // normal mock test on public listing/search/detail pages, duplicating
    // (and undermining) the actual live test experience. Live tests are
    // published exclusively through teacher/live-test/publish_POST.ts.
    const linkedLiveTest = await db
      .selectFrom("liveTests")
      .select("id")
      .where("mockTestId", "=", input.testId)
      .executeTakeFirst();

    if (linkedLiveTest) {
      return new Response(
        superjson.stringify({
          error: "This test is a live competitive test and must be published from its live test management page, not here.",
        }),
        { status: 400 }
      );
    }

    if (!test.title || test.title.trim().length < 3) {
      return new Response(
        superjson.stringify({ error: "Test must have a title (at least 3 characters) before publishing. Please update the basic info." }),
        { status: 400 }
      );
    }

    // Trashed items do not count: a series whose items are all in the Trash is empty.
    const { count } = await db
      .selectFrom("mockTestItems")
      .select(db.fn.count("id").as("count"))
      .where("packageId", "=", input.testId)
      .where("deletedAt", "is", null)
      .executeTakeFirstOrThrow();

    if (Number(count) === 0) {
      return new Response(
        superjson.stringify({
          error: "Cannot publish a test with no test items.",
        }),
        { status: 400 }
      );
    }

    if (!(await hasTestAvailableNow(db, input.testId))) {
      return new Response(superjson.stringify({ error: NO_TEST_AVAILABLE_MESSAGE }), { status: 400 });
    }

    const questionCount = await countSeriesQuestions(db, input.testId);
    if (questionCount < MIN_SERIES_QUESTIONS) {
      return new Response(superjson.stringify({ error: seriesQuestionsShortMessage(questionCount) }), { status: 400 });
    }

    // Ensure aggregate fields are fresh before publishing
    await syncMockTestAggregates(input.testId);

    if (needsReview) {
      const submitted = await submitForReview(
        { contentType: "mock_test", contentId: input.testId, teacherId: test.teacherId },
        claimsBonus,
        input.examBonusCampaignId
      );
      if (!submitted.ok) {
        return new Response(superjson.stringify({ error: submitted.error }), { status: 400 });
      }
      console.log(`Mock test ${input.testId} submitted for review by teacher ${test.teacherId}`);
      const output: OutputType = {
        success: true,
        published: false,
        message: `Your test series has been submitted for review.${submitted.bonusNote} ${REVIEW_QUEUED_NOTE}`,
      };
      return new Response(superjson.stringify(output));
    }

    await db
      .updateTable("mockTests")
      .set({
        isPublished: true,
        wasEverPublished: true,
      })
      .where("id", "=", input.testId)
      .execute();

    console.log(`Mock test ${input.testId} published${unlisted ? " as unlisted" : ""} without review by ${user.role} ${user.id}`);

    const output: OutputType = {
      success: true,
      published: true,
      message: unlisted
        ? "Your test series is live as unlisted. Anyone with its link can open and buy it; it stays out of search and listings."
        : "Your test series is live. Students can find and buy it now.",
    };

    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("Error publishing test:", error);
    if (error instanceof Error) {
      return new Response(superjson.stringify({ error: error.message }), {
        status: 400,
      });
    }
    return new Response(
      superjson.stringify({ error: "An unknown error occurred" }),
      { status: 500 }
    );
  }
}