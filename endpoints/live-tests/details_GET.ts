import { db } from "../../helpers/db";
import { OutputType } from "./details_GET.schema";
import superjson from "superjson";
import { z } from "zod";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { SocialLinks, AwardCertificate } from "../../helpers/teacherProfileTypes";
import { sql } from "kysely";
import { slugify } from "../../helpers/slugify";
import { PRODUCT_DISCLAIMER } from "../../helpers/productDisclaimer";
import { liveTestDiscountPrice } from "../../helpers/liveTestPricing";
import { getLiveTestPaperDurationSeconds } from "../../helpers/liveTestAttemptWindow";
import { liveTestRegistrationDeadline } from "../../helpers/liveTestRegistration";



// Looked up by id (the shipped mobile app) or by slug (the /live-test/:slug page).
const inputSchema = z.union([
  z.object({ id: z.coerce.number().int().positive() }),
  z.object({ slug: z.string().trim().min(1) }),
]);

export async function handle(request: Request) {
  try {
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    const slug = url.searchParams.get("slug");

    const validationResult = inputSchema.safeParse(id !== null ? { id } : { slug });
    if (!validationResult.success) {
      return new Response(
        superjson.stringify({ error: "A valid live test ID or slug is required." }),
        { status: 400 }
      );
    }

    const lookup = validationResult.data;

    const liveTest = await db
      .selectFrom("liveTests")
      .innerJoin("teachers", "teachers.id", "liveTests.teacherId")
      .innerJoin("mockTests", "mockTests.id", "liveTests.mockTestId")
      .leftJoin("exams", "exams.examName", "mockTests.examName")
      .where((eb) =>
        "id" in lookup ? eb("liveTests.id", "=", lookup.id) : eb("mockTests.slug", "=", lookup.slug)
      )
      .where("liveTests.isActive", "=", true)
      .selectAll("liveTests")
      .select([
        "teachers.displayName as teacherName",
        "teachers.avatarUrl as teacherAvatarUrl",
        "teachers.bio as teacherBio",
        "teachers.websiteUrl as teacherWebsiteUrl",
        "teachers.socialLinks as teacherSocialLinks",
        "teachers.awardsCertificates as teacherAwardsCertificates",
        "teachers.publicPhone as teacherPublicPhone",
        "teachers.publicEmail as teacherPublicEmail",
        "teachers.academyName as teacherAcademyName",
        "teachers.isVerified as teacherIsVerified",
        "teachers.slug as teacherSlugCol",
        "mockTests.title as mockTestTitle",
        "mockTests.description as mockTestDescription",
        "mockTests.durationMinutes as mockTestDurationMinutes",
        "mockTests.examName as mockTestExamName",
        "mockTests.slug as mockTestSlug",
        "exams.examSlug",
      ])
      .executeTakeFirst();

    if (!liveTest) {
      return new Response(
        superjson.stringify({ error: "Live test not found." }),
        { status: 404 }
      );
    }

    const liveTestId = liveTest.id;

    await db.updateTable("liveTests")
      .set({ viewCount: sql`view_count + 1` })
      .where("id", "=", liveTestId)
      .execute()
      .catch((err) => console.error("Failed to increment live test view count:", err));

    let isEnrolled = false;
    let hasAttempted = false;
    let userId: number | null = null;
    
    try {
      const { user } = await getServerUserSession(request);
      userId = user.id;
      const enrollment = await db
        .selectFrom("liveTestEnrollments")
        .select("id")
        .where("studentId", "=", user.id)
        .where("liveTestId", "=", liveTestId)
        .executeTakeFirst();
      isEnrolled = !!enrollment;
    } catch (error) {
      // User not authenticated
    }

    // Check if user has attempted any test items from this live test's mock test
    if (userId !== null) {
      const testItemIds = await db
        .selectFrom("mockTestItems")
        .select("id")
        .where("packageId", "=", liveTest.mockTestId)
        .execute();
      
      if (testItemIds.length > 0) {
        const attempt = await db
          .selectFrom("testAttempts")
          .select("id")
          .where("studentId", "=", userId)
          .where("testId", "in", testItemIds.map(item => item.id))
          .executeTakeFirst();
        
        hasAttempted = !!attempt;
      }
    }

    // Fetch the first test item from the mock test package
    const firstTestItem = await db
      .selectFrom("mockTestItems")
      .select("id")
      .where("packageId", "=", liveTest.mockTestId)
      .orderBy("orderIndex", "asc")
      .executeTakeFirst();

    if (!firstTestItem) {
      return new Response(
        superjson.stringify({ 
          error: "No test items found for this live test's mock test package." 
        }),
        { status: 404 }
      );
    }

    // Total running time across the package. Papers with subject-wise or
    // question-wise timing store durationMinutes = 0, so this sums their
    // subject or question durations instead (helpers/liveTestAttemptWindow).
    const totalDurationMinutes = Math.ceil(
      (await getLiveTestPaperDurationSeconds(firstTestItem.id)) / 60
    );

    // Count actual questions from test_questions table
    const totalQuestionsResult = await db
      .selectFrom('testQuestions')
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .where('testQuestions.testId', 'in', (eb) => 
        eb.selectFrom('mockTestItems')
          .select('mockTestItems.id')
          .where('mockTestItems.packageId', '=', liveTest.mockTestId)
      )
      .executeTakeFirst();

    const totalQuestions = totalQuestionsResult?.count ?? 0;

    // Fetch subject names aggregated as comma-separated string
    const subjectData = await db
      .selectFrom("testItemSubjects as tis")
      .where("tis.testItemId", "=", firstTestItem.id)
      .select((eb) => 
        sql<string | null>`string_agg(${eb.ref('tis.subjectName')}, ', ' ORDER BY ${eb.ref('tis.orderIndex')})`.as('aggregatedSubject')
      )
      .executeTakeFirst();

    const aggregatedSubject = subjectData?.aggregatedSubject || null;

    const now = new Date();
        // If registrationDeadline is set, use it; otherwise allow enrollment until test ends
    // Clients get the deadline that applies: null when it was set before the start.
    const registrationDeadline = liveTestRegistrationDeadline(liveTest);
    const enrollmentCutoff = registrationDeadline ?? liveTest.endTime;
    const canEnroll =
      !isEnrolled &&
      now < enrollmentCutoff &&
      liveTest.enrolledCount < liveTest.maxSeats &&
      now < liveTest.endTime;

    // Generate examSlug with fallback
    const examSlug = liveTest.examSlug || (liveTest.mockTestExamName ? slugify(liveTest.mockTestExamName) : null) || "general-exam";

        const responseData: OutputType = {
      ...liveTest,
      registrationDeadline,
      description: liveTest.description,
      price: parseFloat(liveTest.price),
      discountPrice: liveTestDiscountPrice(liveTest.price, liveTest.discountPrice),
      totalPrizePool: parseFloat(liveTest.totalPrizePool),
      firstPrize: parseFloat(liveTest.firstPrize),
      secondPrize: parseFloat(liveTest.secondPrize),
      thirdPrize: parseFloat(liveTest.thirdPrize),
      isEnrolled,
      canEnroll,
      hasAttempted,
      examSlug,
      slug: liveTest.mockTestSlug,
            teacherIsVerified: !!liveTest.teacherIsVerified,
      teacherSlug: liveTest.teacherSlugCol || slugify(liveTest.teacherName),
      teacherProfile: {
        id: liveTest.teacherId,
        name: liveTest.teacherName,
        avatarUrl: liveTest.teacherAvatarUrl,
        bio: liveTest.teacherBio,
        websiteUrl: liveTest.teacherWebsiteUrl,
        socialLinks: liveTest.teacherSocialLinks as SocialLinks | null,
        awardsCertificates: liveTest.teacherAwardsCertificates as AwardCertificate[] | null,
        publicPhone: liveTest.teacherPublicPhone,
        publicEmail: liveTest.teacherPublicEmail,
        academyName: liveTest.teacherAcademyName,
      },
      mockTestDetails: {
        id: liveTest.mockTestId,
        title: liveTest.mockTestTitle,
        description: liveTest.mockTestDescription,
        examName: liveTest.mockTestExamName ?? null,
        durationMinutes: totalDurationMinutes,
        totalQuestions: Number(totalQuestions),
        subject: aggregatedSubject,
        firstTestItemId: firstTestItem.id,
      },
      disclaimer: PRODUCT_DISCLAIMER,
    };

    return new Response(superjson.stringify(responseData));
  } catch (error) {
    console.error("Failed to fetch live test details:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(
      superjson.stringify({
        error: "Failed to fetch live test details.",
        details: errorMessage,
      }),
      { status: 500 }
    );
  }
}