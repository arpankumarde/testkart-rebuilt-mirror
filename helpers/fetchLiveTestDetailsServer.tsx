import { db } from "./db";
import type { InputType, OutputType } from "../endpoints/live-tests/details_GET.schema";
import { sql } from "kysely";
import { slugify } from "./slugify";
import type { SocialLinks, AwardCertificate } from "./teacherProfileTypes";
import { PRODUCT_DISCLAIMER } from "./productDisclaimer";
import { liveTestDiscountPrice } from "./liveTestPricing";

export async function fetchLiveTestDetailsServer(lookup: InputType): Promise<OutputType> {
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
    throw new Error("Live test not found.");
  }

  const firstTestItem = await db
    .selectFrom("mockTestItems")
    .select("id")
    .where("packageId", "=", liveTest.mockTestId)
    .orderBy("orderIndex", "asc")
    .executeTakeFirst();

  if (!firstTestItem) {
    // No paper yet: the page does not exist for visitors, as details_GET answers 404 here.
    throw Object.assign(new Error("No test items found for this live test's mock test package."), { status: 404 });
  }

  const totalDurationResult = await db
    .selectFrom("mockTestItems")
    .select((eb) => eb.fn.sum<number>("durationMinutes").as("totalDuration"))
    .where("packageId", "=", liveTest.mockTestId)
    .executeTakeFirst();

  const totalDurationMinutes = Number(totalDurationResult?.totalDuration ?? 0);

  const totalQuestionsResult = await db
    .selectFrom("testQuestions")
    .select((eb) => eb.fn.countAll<number>().as("count"))
    .where("testQuestions.testId", "in", (eb) =>
      eb.selectFrom("mockTestItems")
        .select("mockTestItems.id")
        .where("mockTestItems.packageId", "=", liveTest.mockTestId)
    )
    .executeTakeFirst();

  const totalQuestions = totalQuestionsResult?.count ?? 0;

  const subjectData = await db
    .selectFrom("testItemSubjects as tis")
    .where("tis.testItemId", "=", firstTestItem.id)
    .select((eb) =>
      sql<string | null>`string_agg(${eb.ref('tis.subjectName')}, ', ' ORDER BY ${eb.ref('tis.orderIndex')})`.as('aggregatedSubject')
    )
    .executeTakeFirst();

  const aggregatedSubject = subjectData?.aggregatedSubject || null;

  const examSlug = liveTest.examSlug || (liveTest.mockTestExamName ? slugify(liveTest.mockTestExamName) : null) || "general-exam";

  return {
    ...liveTest,
    description: liveTest.description,
    price: parseFloat(liveTest.price as string),
    discountPrice: liveTestDiscountPrice(liveTest.price, liveTest.discountPrice),
    totalPrizePool: parseFloat(liveTest.totalPrizePool as string),
    firstPrize: parseFloat(liveTest.firstPrize as string),
    secondPrize: parseFloat(liveTest.secondPrize as string),
    thirdPrize: parseFloat(liveTest.thirdPrize as string),
    isEnrolled: false,
    canEnroll: false,
    hasAttempted: false,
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
}