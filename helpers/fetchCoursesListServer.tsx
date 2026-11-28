import { db } from "./db";
import { sql } from "kysely";
import type { InputType, OutputType } from "../endpoints/courses/list_GET.schema";
import { slugify } from "./slugify";
import { contentInExam } from "./contentExams";
import { matchesAnyLanguage } from "./languageFilter";
import { paidFirst, sortPutsPaidFirst } from "./paidFirst";
import { courseDiscountPrice, courseEffectivePriceSql } from "./coursePricing";
import { withCourseCouponOffers } from "./courseCouponOffersServer";

/**
 * Direct-DB counterpart to endpoints/courses/list_GET.ts, for use ONLY from
 * page prefetch (e.g. pages/exams.$examSlug.courses.prefetch.ts) — see
 * helpers/fetchBlogPostDetailServer.tsx for why the network endpoint can't
 * be called from within the SSR pass. Keep in sync with
 * endpoints/courses/list_GET.ts.
 *
 * scope.ids limits the list to those courses (the hub's Featured row,
 * helpers/catalogueFeatured); the endpoint has no such filter.
 */
export async function fetchCoursesListServer(
  filters: InputType = {},
  scope: { ids?: number[] } = {}
): Promise<OutputType> {
  const search = filters.search;
  const examId = filters.examId;
  const level = filters.level;
  const language = filters.language;
  const priceType = filters.priceType;
  const minPrice = filters.minPrice;
  const maxPrice = filters.maxPrice;
  const sortBy = filters.sortBy || "newest";
  const page = filters.page ? parseInt(filters.page, 10) : 1;
  const limit = filters.limit ? parseInt(filters.limit, 10) : 6;

  let query = db
    .selectFrom("courses")
    .innerJoin("teachers", "teachers.id", "courses.teacherId")
    .select([
      "courses.id",
      "courses.slug",
      "courses.title",
      "courses.description",
      "courses.thumbnailUrl",
      "courses.thumbnailImageUrl",
      "courses.introVideoUrl",
      "courses.price",
      "courses.discountPrice",
      "courses.level",
      "courses.language",
      "courses.languages",
      "courses.status",
      "courses.publishedAt",
      "courses.views",
      "courses.examId",
      "courses.examName",
      "teachers.displayName as teacherName",
      "teachers.isVerified as teacherIsVerified",
      "teachers.avatarUrl as teacherAvatarUrl",
      "teachers.tagline as teacherTagline",
      "teachers.yearsOfExperience as teacherYearsOfExperience",
      "teachers.slug as teacherSlugCol",
    ])
    .select((eb) => [
      sql<number>`(
        SELECT COUNT(*)
        FROM course_enrollments
        WHERE course_enrollments.course_id = courses.id
      )`.as("enrollmentCount"),
      sql<number | null>`(
        SELECT AVG(r.rating)
        FROM reviews r
        WHERE r.course_id = courses.id
      )`.as("avgRating"),
      sql<number>`(
        SELECT COUNT(*)
        FROM reviews r
        WHERE r.course_id = courses.id
      )`.as("ratingsCount"),
    ])
    .where("courses.status", "=", "published")
    .where("courses.visibility", "=", "public");

  if (scope.ids) query = query.where("courses.id", "in", scope.ids.length > 0 ? scope.ids : [-1]);

  if (search) {
    const searchPattern = `%${search}%`;
    query = query.where((eb) =>
      eb.or([
        eb("courses.title", "ilike", searchPattern),
        eb("courses.description", "ilike", searchPattern),
      ])
    );
  }

  if (examId) query = query.where(contentInExam("course", "courses.id", "courses.examId", Number(examId)));
  if (level) query = query.where("courses.level", "=", level as "beginner" | "intermediate" | "advanced");

  if (language) {
    query = query.where(matchesAnyLanguage("courses", language.split(",")));
  }

  if (priceType === "free") {
    query = query.where("courses.price", "=", "0");
  } else if (priceType === "paid") {
    query = query.where("courses.price", ">", "0");
    if (minPrice) query = query.where(courseEffectivePriceSql, ">=", minPrice);
    if (maxPrice) query = query.where(courseEffectivePriceSql, "<=", maxPrice);
  }

  const countQuery = query.clearSelect().select((eb) => eb.fn.countAll<number>().as("count"));
  const countResult = await countQuery.executeTakeFirst();
  const totalCount = Number(countResult?.count ?? 0);

  if (sortPutsPaidFirst(sortBy)) {
    query = query.orderBy(paidFirst(courseEffectivePriceSql));
  }
  switch (sortBy) {
    case "price_asc":
      query = query.orderBy(courseEffectivePriceSql, "asc");
      break;
    case "price_desc":
      query = query.orderBy(courseEffectivePriceSql, "desc");
      break;
    case "popular":
      query = query.orderBy(sql`(
        (SELECT COUNT(*) FROM course_enrollments WHERE course_id = courses.id AND enrolled_at > NOW() - INTERVAL '7 days') * 3 +
        (SELECT COUNT(*) FROM course_enrollments WHERE course_id = courses.id AND enrolled_at > NOW() - INTERVAL '30 days')
      )`, "desc").orderBy(sql`COALESCE(courses.views, 0)`, "desc");
      break;
    case "newest":
    default:
      query = query.orderBy("courses.publishedAt", "desc");
      break;
  }

  const offset = (page - 1) * limit;
  query = query.limit(limit).offset(offset);

  const courses = await query.execute();
  const totalPages = Math.ceil(totalCount / limit);

  return {
    courses: (await withCourseCouponOffers(courses)).map((course) => ({
      ...course,
      price: Number(course.price),
      discountPrice: courseDiscountPrice(course.price, course.discountPrice),
      enrollmentCount: Number(course.enrollmentCount),
      views: Number(course.views ?? 0),
      teacherIsVerified: !!course.teacherIsVerified,
      teacherAvatarUrl: course.teacherAvatarUrl ?? null,
      teacherTagline: course.teacherTagline ?? null,
      teacherYearsOfExperience: course.teacherYearsOfExperience ?? null,
      teacherSlug: course.teacherSlugCol || slugify(course.teacherName),
      avgRating: course.avgRating !== null && course.avgRating !== undefined ? Number(course.avgRating) : null,
      ratingsCount: Number(course.ratingsCount),
    })),
    pagination: { page, limit, totalCount, totalPages },
  };
}
