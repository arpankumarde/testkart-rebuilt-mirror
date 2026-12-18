import { db } from "../../helpers/db";
import { fetchTestsListServer } from "../../helpers/fetchTestsListServer";
import { sql } from "kysely";
import { OutputType } from "./list_GET.schema";
import superjson from "superjson";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { slugify } from "../../helpers/slugify";
import { contentInExam } from "../../helpers/contentExams";
import { matchesAnyLanguage } from "../../helpers/languageFilter";
import { mockTestShownPriceSql, paidFirst, sortPutsPaidFirst } from "../../helpers/paidFirst";
import { mockTestValueScoreSql, relatedToMockTest } from "../../helpers/mockTestRecommendation";
import { activeAccessSql } from "../../helpers/accessPlansServer";
import { isPublicView, listCacheHeaders } from "../../helpers/publicEdgeCache";

export async function handle(request: Request) {
  try {
    // Signed-in callers get their enrolment marks; the cached public view never reads the session.
    let userId: number | null = null;
    if (!isPublicView(request)) {
      try {
        const { user } = await getServerUserSession(request);
        userId = user.id;
      } catch {
        // Anonymous visitors simply get no enrolment marks.
      }
    }

    // Parse query parameters
    const url = new URL(request.url);
    const search = url.searchParams.get('search');
    const examId = url.searchParams.get('examId');
    const language = url.searchParams.get('language');
    const priceType = url.searchParams.get('priceType');
    const minPrice = url.searchParams.get('minPrice');
    const maxPrice = url.searchParams.get('maxPrice');
    const sortBy = url.searchParams.get('sortBy') || 'popular';
    const page = parseInt(url.searchParams.get('page') || '1', 10);
    const limit = parseInt(url.searchParams.get('limit') || '20', 10);
    // Reuse the anonymous SSR query for all pages of the default catalogue.
    if (isPublicView(request) && url.searchParams.get("diversity")==="hub" &&
        sortBy==="popular" && !search && !examId && !language && !priceType &&
        !minPrice && !maxPrice && !url.searchParams.get("relatedTo")) {
      if (!Number.isSafeInteger(page) || page<1 || limit!==12)
        return new Response("Invalid catalogue page", {status:400});
      const result=await fetchTestsListServer({sortBy:"popular",diversity:"hub",page:String(page),limit:"12"});
      return new Response(superjson.stringify(result),{headers:listCacheHeaders(request)});
    }

    // Start building the query
    let query = db
      .selectFrom("mockTests")
      .innerJoin("teachers", "teachers.id", "mockTests.teacherId")
      .leftJoin("exams", "exams.id", "mockTests.examId")
      .select([
        "mockTests.id",
        "mockTests.slug",
        "mockTests.title",
        "mockTests.description",
        "mockTests.subject",
        "mockTests.price",
        "mockTests.discountPrice",
        "mockTests.totalQuestions",
        "mockTests.thumbnailUrl",
        "mockTests.introVideoUrl",
        "mockTests.totalTests",
        "mockTests.freeTestsCount",
        "mockTests.creatorName",
        "mockTests.studentsEnrolled",
        "mockTests.rating",
        "mockTests.reviewsCount",
        "mockTests.examName",
        "mockTests.language",
        "mockTests.languages",
        "mockTests.views",
        "teachers.displayName as teacherName",
        "teachers.isVerified as teacherIsVerified",
        "teachers.avatarUrl as teacherAvatarUrl",
        "teachers.tagline as teacherTagline",
        "teachers.yearsOfExperience as teacherYearsOfExperience",
        "teachers.slug as teacherSlug",
        "exams.examSlug",
                // Calculate total duration accounting for subject-wise and question-wise timing
        sql<number>`COALESCE((
          SELECT SUM(
            CASE
              WHEN mti.subject_wise_timing = true THEN
                COALESCE((SELECT SUM(COALESCE(tis.duration_minutes, 0)) FROM test_item_subjects tis WHERE tis.test_item_id = mti.id), 0)
              WHEN mti.question_wise_timing = true THEN
                CEIL(COALESCE((SELECT SUM(COALESCE(tq.duration_seconds, 0)) FROM test_questions tq WHERE tq.test_id = mti.id), 0) / 60.0)
              ELSE mti.duration_minutes
            END
          )
                    FROM mock_test_items mti
          WHERE mti.package_id = "mock_tests"."id"
          AND mti.deleted_at IS NULL
        ), 0)`.as('durationMinutes'),
        // Count actual questions from test_questions table across all test items
        // in the package. Trashed items are excluded to match the totalTests /
        // freeTestsCount counts below and the duration sum above — otherwise a
        // card advertises questions that belong to tests the teacher withdrew
        // and that the series page no longer lists.
        (eb) => eb.selectFrom('testQuestions')
          .select((eb) => eb.fn.countAll<number>().as('count'))
          .whereRef('testQuestions.testId', 'in', (eb) => 
            eb.selectFrom('mockTestItems')
              .select('mockTestItems.id')
              .whereRef('mockTestItems.packageId', '=', 'mockTests.id')
              .where('mockTestItems.deletedAt', 'is', null)
          )
          .as('actualQuestionCount')
      ])
      .where("mockTests.isPublished", "=", true)
      .where("mockTests.visibility", "=", "public")
      .where("mockTests.deletedAt", "is", null);

    // Exclude mock tests that are associated with live tests
    query = query.where((eb) => 
      eb.not(
        eb.exists(
          eb.selectFrom('liveTests')
            .select('liveTests.id')
            .whereRef('liveTests.mockTestId', '=', 'mockTests.id')
        )
      )
    );

    // relatedTo keeps only the other series that share an exam with the given one
    // (the series page's "more for this exam" block).
    const relatedToId = parseInt(url.searchParams.get('relatedTo') || '', 10);
    if (Number.isFinite(relatedToId)) {
      const source = await db.selectFrom("mockTests").select("title").where("id", "=", relatedToId).executeTakeFirst();
      query = query.where(relatedToMockTest(relatedToId, source?.title));
    }

    // Apply filters
    if (search) {
      const searchPattern = `%${search}%`;
      query = query.where((eb) =>
        eb.or([
          eb("mockTests.title", "ilike", searchPattern),
          eb("mockTests.description", "ilike", searchPattern),
          eb("mockTests.subject", "ilike", searchPattern),
          eb("mockTests.creatorName", "ilike", searchPattern),
          eb("mockTests.examName", "ilike", searchPattern),
        ])
      );
    }

    // Rows present the requested exam even when it is not their primary exam, because clients (the
    // mobile app) filter the list on examSlug.
    let requestedExam: { examName: string; examSlug: string } | undefined;
    if (examId) {
      const requestedExamId = parseInt(examId, 10);
      query = query.where(contentInExam("mock_test", "mockTests.id", "mockTests.examId", requestedExamId));
      requestedExam = await db
        .selectFrom("exams")
        .select(["examName", "examSlug"])
        .where("id", "=", requestedExamId)
        .executeTakeFirst();
    }

    if (language) {
      query = query.where(matchesAnyLanguage("mockTests", language.split(',')));
    }

    if (priceType === 'free') {
      query = query.where("mockTests.price", "=", "0");
    } else if (priceType === 'paid') {
      query = query.where("mockTests.price", ">", "0");
      
      if (minPrice) {
        query = query.where("mockTests.price", ">=", minPrice);
      }
      if (maxPrice) {
        query = query.where("mockTests.price", "<=", maxPrice);
      }
    }

    // Get total count before pagination
    const countQuery = query.clearSelect().select((eb) => eb.fn.countAll<number>().as('count'));
    const countResult = await countQuery.executeTakeFirst();
    const totalCount = Number(countResult?.count ?? 0);

    // Apply sorting. Price sorts use the price the card shows (the discount
    // price when set), not the list price, and break ties by views so equal
    // prices keep a sensible order.
    const effectivePrice = mockTestShownPriceSql;
    if (sortPutsPaidFirst(sortBy)) {
      query = query.orderBy(paidFirst(mockTestShownPriceSql));
    }
    switch (sortBy) {
      case 'price_asc':
        query = query.orderBy(effectivePrice, "asc").orderBy(sql`COALESCE(mock_tests.views, 0)`, "desc");
        break;
      case 'price_desc':
        query = query.orderBy(effectivePrice, "desc").orderBy(sql`COALESCE(mock_tests.views, 0)`, "desc");
        break;
            case 'popular':
        query = query.orderBy(sql`(
          (SELECT COUNT(*) FROM mock_test_enrollments WHERE mock_test_id = mock_tests.id AND enrolled_at > NOW() - INTERVAL '7 days') * 3 +
          (SELECT COUNT(*) FROM mock_test_enrollments WHERE mock_test_id = mock_tests.id AND enrolled_at > NOW() - INTERVAL '30 days')
        )`, "desc").orderBy(mockTestValueScoreSql, "desc").orderBy(sql`COALESCE(mock_tests.views, 0)`, "desc");
        break;
      case 'recommended':
        query = query.orderBy(mockTestValueScoreSql, "desc").orderBy(sql`COALESCE(mock_tests.views, 0)`, "desc");
        break;
      case 'rating':
        query = query.orderBy(sql`"mock_tests"."rating" desc nulls last`);
        break;
      case 'newest':
      default:
        query = query.orderBy("mockTests.createdAt", "desc");
        break;
    }
    // Unique last key so equal sort values cannot repeat or skip rows across pages
    query = query.orderBy("mockTests.id", "desc");

    // Apply pagination
    const offset = (page - 1) * limit;
    query = query.limit(limit).offset(offset);

    const tests = await query.execute();

    // Bulk-fetch all mockTestItems for the fetched tests to calculate accurate counts
    const testIds = tests.map(test => test.id);
    
    let mockTestItemsByPackage: Map<number, { total: number; free: number }> = new Map();
    
    if (testIds.length > 0) {
            const mockTestItems = await db
        .selectFrom("mockTestItems")
        .select(["packageId", "isFree"])
        .where("packageId", "in", testIds)
        .where("deletedAt", "is", null)
        .where((eb) =>
          eb.exists(
            eb
              .selectFrom("testQuestions")
              .select("testQuestions.id")
              .whereRef("testQuestions.testId", "=", "mockTestItems.id")
          )
        )
        .execute();
      
      // Aggregate counts in JavaScript
      mockTestItems.forEach(item => {
        const existing = mockTestItemsByPackage.get(item.packageId) || { total: 0, free: 0 };
        existing.total += 1;
                if (item.isFree) {
          existing.free += 1;
        }
        mockTestItemsByPackage.set(item.packageId, existing);
      });
    }
    
    // Batch fetch enrollment status if user is authenticated
    let enrolledSet = new Set<number>();
    if (userId !== null && testIds.length > 0) {
      const enrollments = await db
        .selectFrom("mockTestEnrollments")
        .select("mockTestId")
        .where("studentId", "=", userId)
        .where("mockTestId", "in", testIds)
        .where(activeAccessSql("mockTestEnrollments.accessExpiresAt"))
        .execute();
      
      enrollments.forEach(e => enrolledSet.add(e.mockTestId));
    }

    const testsWithEnrollment = tests.map((test) => {
        const isEnrolled = enrolledSet.has(test.id);
        const actualQuestionCount = test.actualQuestionCount ?? 0;
        const durationMinutes = test.durationMinutes ?? 0;
        const price = parseFloat(test.price);
        const discountPrice = test.discountPrice ? parseFloat(test.discountPrice) : null;
        const rating = test.rating ? parseFloat(test.rating) : null;
        
        // Override totalTests and freeTestsCount with computed values from mockTestItems
        const itemCounts = mockTestItemsByPackage.get(test.id) || { total: 0, free: 0 };
        const totalTests = itemCounts.total;
        const freeTestsCount = itemCounts.free;
        
        // Generate examSlug fallback if exam_slug is null
        let examSlug = requestedExam?.examSlug ?? test.examSlug;
        const examName = requestedExam?.examName ?? test.examName;
        if (!examSlug && examName) {
          const fallbackSlug = slugify(examName);
          examSlug = fallbackSlug || "general-exam";
        }
        
        return {
          ...test,
          examName,
          durationMinutes,
          price,
          discountPrice,
          rating,
          actualQuestionCount,
          totalTests,
          freeTestsCount,
          isEnrolled,
         examSlug,
         views: test.views ?? 0,
         teacherIsVerified: !!test.teacherIsVerified,
         teacherAvatarUrl: test.teacherAvatarUrl ?? null,
         teacherTagline: test.teacherTagline ?? null,
         teacherYearsOfExperience: test.teacherYearsOfExperience ?? null,
         teacherSlug: test.teacherSlug ?? null,
        };
      });
    
    const totalPages = Math.ceil(totalCount / limit);
    
    return new Response(superjson.stringify({ 
      tests: testsWithEnrollment,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages,
      }
    } satisfies OutputType), { headers: listCacheHeaders(request) });
  } catch (error) {
    console.error("Failed to fetch mock tests:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(
      superjson.stringify({ error: "Failed to fetch mock tests.", details: errorMessage }),
      { status: 500 }
    );
  }
}