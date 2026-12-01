import { sql, type RawBuilder } from "kysely";
import { db } from "./db";
import { courseDiscountPrice } from "./coursePricing";
import { productDiscountPrice } from "./digitalProductPricing";
import { loadCourseCouponOffers } from "./courseCouponOffersServer";
import { contentInExams, type ContentExamKind } from "./contentExams";
import type { SearchOrganizationItem, SearchResultItem } from "../endpoints/homepage/search_GET.schema";
import type { SearchExamMatch } from "../endpoints/search/intents_GET.schema";

/*
 * Site search, shared by homepage/search (every category at once, also called by the mobile app) and
 * search/intents + search/results (the web search page, one intent at a time). Each finder takes a
 * WHERE predicate, so the two surfaces share the queries and the result shapes but not the matching.
 */

export type SearchPredicate = RawBuilder<boolean>;

/* Content from verified teachers ranks above everything else; popularity orders within each half. */
const verifiedTeacherFirst = sql`coalesce(teachers.is_verified, false)`;

const escapeLike = (value: string) => value.replace(/[%_\\]/g, (c) => `\\${c}`);
const containsPattern = (value: string) => `%${escapeLike(value)}%`;

/* ---------- Topic: what the query is about ---------- */

const MAX_QUERY_WORDS = 8;
const MAX_TOKENS = 6;
/** Exams whose content counts as on-topic. A broad word such as "ssc" names dozens. */
const TOPIC_EXAMS = 40;
/** Exams offered as exam guide links. */
const GUIDE_EXAMS = 6;
/** A last word this long is treated as still being typed, so "neet u" is not required but "nee" finds NEET. */
const PREFIX_MIN = 3;

export type SearchTopic = {
  q: string;
  /** Distinct lower-case query words. Text matches need every one of them. */
  tokens: string[];
  /** Exams the query names. Content listed under any of them is on topic even when its title does not say so. */
  examIds: number[];
  exams: SearchExamMatch[];
  /** Query words beyond the exam name ("physics" in "neet physics"), which in-exam content must carry in its title. */
  extraTokens: string[];
  label: string;
};

const splitWords = (value: string) => value.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Where `needle` runs as consecutive words of `haystack`, or -1. The needle's last word may be a prefix. */
function runIndex(haystack: string[], needle: string[], lastIsPrefix: boolean): number {
  if (needle.length === 0) return -1;
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      const word = haystack[i + j];
      const want = needle[j];
      const matches = lastIsPrefix && j === needle.length - 1 ? word.startsWith(want) : word === want;
      if (!matches) continue outer;
    }
    return i;
  }
  return -1;
}

export async function resolveSearchTopic(rawQuery: string): Promise<SearchTopic> {
  const q = rawQuery.trim();
  const queryWords = splitWords(q.toLowerCase()).slice(0, MAX_QUERY_WORDS);
  const tokens = [...new Set(queryWords)].slice(0, MAX_TOKENS);
  const topic: SearchTopic = { q, tokens, examIds: [], exams: [], extraTokens: [], label: q };

  const probes = tokens.filter((t) => t.length >= 2).map(containsPattern);
  if (probes.length === 0) return topic;

  const candidates = await db
    .selectFrom("exams")
    .select(["id", "examName", "examSlug", "orderIndex"])
    .where(sql<boolean>`exam_name ILIKE ANY(${probes}::text[])`)
    .limit(400)
    .execute();

  const lastIsPrefix = (queryWords[queryWords.length - 1]?.length ?? 0) >= PREFIX_MIN;
  const covering: { exam: (typeof candidates)[number]; at: number; exact: boolean }[] = [];
  const contained: { exam: (typeof candidates)[number]; words: string[] }[] = [];

  for (const exam of candidates) {
    const words = splitWords(exam.examName.toLowerCase());
    const at = runIndex(words, queryWords, lastIsPrefix);
    if (at >= 0) {
      covering.push({ exam, at, exact: at === 0 && words.length === queryWords.length });
    } else if (runIndex(queryWords, words, false) >= 0) {
      contained.push({ exam, words });
    }
  }

  const listed = (orderIndex: number | null) => (orderIndex && orderIndex > 0 ? orderIndex : 1000);

  if (covering.length > 0) {
    covering.sort(
      (a, b) =>
        Number(b.exact) - Number(a.exact) ||
        Number(a.at > 0) - Number(b.at > 0) ||
        listed(a.exam.orderIndex) - listed(b.exam.orderIndex) ||
        a.exam.examName.length - b.exam.examName.length ||
        a.exam.examName.localeCompare(b.exam.examName)
    );
    const best = covering[0];
    // "ugc" reads as "UGC NET", but "physics" stays "Physics" rather than becoming "GATE Physics".
    const label =
      covering.length === 1 && best.at === 0
        ? best.exam.examName
        : splitWords(best.exam.examName).slice(best.at, best.at + queryWords.length).join(" ") || q;
    const ordered = covering.map((c) => c.exam);
    return {
      ...topic,
      examIds: ordered.slice(0, TOPIC_EXAMS).map((e) => e.id),
      exams: ordered.slice(0, GUIDE_EXAMS).map(({ id, examName, examSlug }) => ({ id, examName, examSlug })),
      label,
    };
  }

  if (contained.length > 0) {
    const longest = Math.max(...contained.map((c) => c.words.length));
    const best = contained.filter((c) => c.words.length === longest).slice(0, 3);
    const examWords = new Set(best[0].words);
    return {
      ...topic,
      examIds: best.map((c) => c.exam.id),
      exams: best.map(({ exam: { id, examName, examSlug } }) => ({ id, examName, examSlug })),
      extraTokens: tokens.filter((t) => !examWords.has(t)),
      label: best[0].exam.examName,
    };
  }

  return topic;
}

/* ---------- Topic predicates ---------- */

const always: SearchPredicate = sql<boolean>`true`;

function everyToken(haystack: RawBuilder<unknown>, tokens: string[]): SearchPredicate {
  if (tokens.length === 0) return always;
  return sql<boolean>`(${sql.join(
    tokens.map((t) => sql`${haystack} ILIKE ${containsPattern(t)}`),
    sql` AND `
  )})`;
}

const joinedText = (refs: string[]) => sql`concat_ws(' ', ${sql.join(refs.map((r) => sql.ref(r)))})`;

type TopicContentKind = "test" | "course" | "notes";

const TOPIC_CONTENT: Record<TopicContentKind, { examKind: ContentExamKind; fields: string[] }> = {
  test: { examKind: "mock_test", fields: ["title", "examName", "subject"] },
  course: { examKind: "course", fields: ["title", "examName"] },
  notes: { examKind: "digital_product", fields: ["title", "examName", "category"] },
};

/**
 * The item is about the topic: every query word is in its title, exam or subject, or it is listed
 * under an exam the query names and carries any further query words in its title.
 * Descriptions and teacher names are left out on purpose: they matched nearly everything.
 */
export function contentMatchesTopic(kind: TopicContentKind, alias: string, topic: SearchTopic): SearchPredicate {
  const { examKind, fields } = TOPIC_CONTENT[kind];
  const text = everyToken(joinedText(fields.map((f) => `${alias}.${f}`)), topic.tokens);
  if (topic.examIds.length === 0) return text;
  const inExam = contentInExams(examKind, `${alias}.id`, `${alias}.examId`, topic.examIds);
  return sql<boolean>`(${text} OR (${inExam} AND ${everyToken(sql.ref(`${alias}.title`), topic.extraTokens)}))`;
}

export function bundleMatchesTopic(topic: SearchTopic): SearchPredicate {
  return everyToken(joinedText(["courseBundles.title"]), topic.tokens);
}

/** The teacher has published, public content about the topic. */
export function teachesTopic(teacherIdRef: string, topic: SearchTopic): SearchPredicate {
  const teacher = sql.ref(teacherIdRef);
  return sql<boolean>`(
    EXISTS (
      SELECT 1 FROM mock_tests tm
      WHERE tm.teacher_id = ${teacher} AND tm.is_published = true AND tm.visibility = 'public' AND tm.deleted_at IS NULL
        AND ${contentMatchesTopic("test", "tm", topic)}
    )
    OR EXISTS (
      SELECT 1 FROM courses tc
      WHERE tc.teacher_id = ${teacher} AND tc.status = 'published' AND tc.visibility = 'public'
        AND ${contentMatchesTopic("course", "tc", topic)}
    )
    OR EXISTS (
      SELECT 1 FROM digital_products td
      WHERE td.teacher_id = ${teacher} AND td.status = 'published' AND td.is_published = true AND td.visibility = 'public'
        AND ${contentMatchesTopic("notes", "td", topic)}
    )
  )`;
}

export function organizationMatchesTopic(topic: SearchTopic): SearchPredicate {
  return sql<boolean>`(
    ${everyToken(joinedText(["organizations.name", "organizations.location"]), topic.tokens)}
    OR EXISTS (
      SELECT 1 FROM organization_teachers ot
      WHERE ot.organization_id = organizations.id AND ot.status = 'approved'
        AND ${teachesTopic("ot.teacherId", topic)}
    )
  )`;
}

/** Exam News stories about the topic, for examNewsPublicServer (`p` is the story, `e` its exam). */
export function newsMatchesTopic(topic: SearchTopic): SearchPredicate {
  const text = everyToken(joinedText(["p.title", "e.examName"]), topic.tokens);
  if (topic.examIds.length === 0) return text;
  return sql<boolean>`(${text} OR (p.exam_id = ANY(${topic.examIds}::int[]) AND ${everyToken(
    sql.ref("p.title"),
    topic.extraTokens
  )}))`;
}

/** Items whose title holds the whole query rank first within their half. */
export const titleHasQuery = (titleRef: string, topic: SearchTopic) =>
  sql<boolean>`${sql.ref(titleRef)} ILIKE ${containsPattern(topic.q)}`;

/* ---------- The homepage/search matching, kept as it was for the shipped mobile app ---------- */

export function legacySearchPredicates(q: string) {
  const term = `%${q}%`;
  return {
    tests: sql<boolean>`(
      mock_tests.title ILIKE ${term} OR mock_tests.description ILIKE ${term} OR mock_tests.subject ILIKE ${term}
      OR mock_tests.exam_name ILIKE ${term}
      OR EXISTS (SELECT 1 FROM mock_test_exams mte WHERE mte.mock_test_id = mock_tests.id AND mte.exam_name ILIKE ${term})
      OR teachers.display_name ILIKE ${term}
    )`,
    courses: sql<boolean>`(courses.title ILIKE ${term} OR courses.description ILIKE ${term} OR teachers.display_name ILIKE ${term})`,
    bundles: sql<boolean>`(course_bundles.title ILIKE ${term} OR course_bundles.description ILIKE ${term} OR teachers.display_name ILIKE ${term})`,
    products: sql<boolean>`(digital_products.title ILIKE ${term} OR digital_products.description ILIKE ${term} OR teachers.display_name ILIKE ${term})`,
    organizations: sql<boolean>`(organizations.name ILIKE ${term} OR organizations.description ILIKE ${term} OR organizations.location ILIKE ${term})`,
  };
}

/* ---------- Finders ---------- */

type FindOptions = { limit: number; relevance?: RawBuilder<unknown> };

const toCount = (row: { total: string | number | bigint } | undefined) => Number(row?.total ?? 0);
const countAll = sql<string>`count(*)`.as("total");

const testsBase = (match: SearchPredicate) =>
  db
    .selectFrom("mockTests")
    .innerJoin("teachers", "teachers.id", "mockTests.teacherId")
    .where("mockTests.isPublished", "=", true)
    .where("mockTests.visibility", "=", "public")
    .where("mockTests.deletedAt", "is", null)
    .where((eb) =>
      eb.not(eb.exists(eb.selectFrom("liveTests").select("liveTests.id").whereRef("liveTests.mockTestId", "=", "mockTests.id")))
    )
    .where(match);

export async function findSearchTests(match: SearchPredicate, { limit, relevance }: FindOptions): Promise<SearchResultItem[]> {
  let query = testsBase(match)
    .select([
      "mockTests.id",
      "mockTests.slug",
      "mockTests.title",
      "mockTests.thumbnailUrl",
      "mockTests.price",
      "mockTests.discountPrice",
      "mockTests.examName",
      "mockTests.views",
      "mockTests.rating",
      "mockTests.reviewsCount",
      "teachers.displayName as teacherName",
      "teachers.isVerified as teacherIsVerified",
      "teachers.avatarUrl as teacherAvatarUrl",
      "teachers.tagline as teacherTagline",
      "teachers.yearsOfExperience as teacherYearsOfExperience",
      "teachers.slug as teacherSlug",
    ])
    .orderBy(verifiedTeacherFirst, "desc");
  if (relevance) query = query.orderBy(relevance, "desc");
  const rows = await query
    .orderBy(
      sql`(SELECT COUNT(*) FROM mock_test_enrollments WHERE mock_test_id = mock_tests.id AND enrolled_at > NOW() - INTERVAL '60 days')`,
      "desc"
    )
    .limit(limit)
    .execute();

  return rows.map((t) => ({
    id: t.id,
    slug: t.slug,
    title: t.title,
    thumbnailUrl: t.thumbnailUrl,
    price: Number(t.price),
    discountPrice: t.discountPrice ? Number(t.discountPrice) : null,
    teacherName: t.teacherName,
    teacherIsVerified: !!t.teacherIsVerified,
    teacherAvatarUrl: t.teacherAvatarUrl ?? null,
    teacherTagline: t.teacherTagline ?? null,
    teacherYearsOfExperience: t.teacherYearsOfExperience ?? null,
    teacherSlug: t.teacherSlug ?? null,
    views: Number(t.views ?? 0),
    category: t.examName,
    type: "test",
    examName: t.examName ?? null,
    rating: t.rating != null ? Number(t.rating) : null,
    reviewsCount: Number(t.reviewsCount ?? 0),
  }));
}

export const countSearchTests = async (match: SearchPredicate) =>
  toCount(await testsBase(match).select(countAll).executeTakeFirst());

const coursesBase = (match: SearchPredicate) =>
  db
    .selectFrom("courses")
    .innerJoin("teachers", "teachers.id", "courses.teacherId")
    .where("courses.status", "=", "published")
    .where("courses.visibility", "=", "public")
    .where(match);

export async function findSearchCourses(match: SearchPredicate, { limit, relevance }: FindOptions): Promise<SearchResultItem[]> {
  let query = coursesBase(match)
    .select([
      "courses.id",
      "courses.slug",
      "courses.title",
      "courses.thumbnailImageUrl as thumbnailUrl",
      "courses.price",
      "courses.discountPrice",
      "courses.views",
      "courses.examName",
      "teachers.displayName as teacherName",
      "teachers.isVerified as teacherIsVerified",
      "teachers.avatarUrl as teacherAvatarUrl",
      "teachers.tagline as teacherTagline",
      "teachers.yearsOfExperience as teacherYearsOfExperience",
      "teachers.slug as teacherSlug",
    ])
    .orderBy(verifiedTeacherFirst, "desc");
  if (relevance) query = query.orderBy(relevance, "desc");
  const rows = await query
    .orderBy(
      sql`(SELECT COUNT(*) FROM course_enrollments WHERE course_id = courses.id AND enrolled_at > NOW() - INTERVAL '60 days')`,
      "desc"
    )
    .limit(limit)
    .execute();

  const offers = await loadCourseCouponOffers(rows.map((c) => c.id));
  return rows.map((c) => ({
    id: c.id,
    slug: c.slug,
    title: c.title,
    thumbnailUrl: c.thumbnailUrl,
    price: Number(c.price),
    discountPrice: courseDiscountPrice(c.price, c.discountPrice),
    teacherName: c.teacherName,
    teacherIsVerified: !!c.teacherIsVerified,
    teacherAvatarUrl: c.teacherAvatarUrl ?? null,
    teacherTagline: c.teacherTagline ?? null,
    teacherYearsOfExperience: c.teacherYearsOfExperience ?? null,
    teacherSlug: c.teacherSlug ?? null,
    views: Number(c.views ?? 0),
    category: c.examName ?? null,
    type: "course",
    couponOffer: offers.get(c.id) ?? null,
  }));
}

export const countSearchCourses = async (match: SearchPredicate) =>
  toCount(await coursesBase(match).select(countAll).executeTakeFirst());

const bundlesBase = (match: SearchPredicate) =>
  db
    .selectFrom("courseBundles")
    .innerJoin("teachers", "teachers.id", "courseBundles.teacherId")
    .where("courseBundles.isPublished", "=", true)
    .where("courseBundles.visibility", "=", "public")
    .where(match);

export async function findSearchBundles(match: SearchPredicate, { limit, relevance }: FindOptions): Promise<SearchResultItem[]> {
  let query = bundlesBase(match)
    .select([
      "courseBundles.id",
      "courseBundles.slug",
      "courseBundles.title",
      "courseBundles.thumbnailUrl",
      "courseBundles.price",
      "courseBundles.originalPrice",
      "teachers.displayName as teacherName",
      "teachers.isVerified as teacherIsVerified",
      "teachers.avatarUrl as teacherAvatarUrl",
      "teachers.tagline as teacherTagline",
      "teachers.yearsOfExperience as teacherYearsOfExperience",
      "teachers.slug as teacherSlug",
    ])
    .select(() => [
      sql<number>`(SELECT COUNT(*) FROM course_bundle_items WHERE course_bundle_items.bundle_id = course_bundles.id)`.as("itemCount"),
    ])
    .orderBy(verifiedTeacherFirst, "desc");
  if (relevance) query = query.orderBy(relevance, "desc");
  const rows = await query
    .orderBy(
      sql`(SELECT COUNT(*) FROM bundle_enrollments WHERE bundle_id = course_bundles.id AND created_at > NOW() - INTERVAL '60 days')`,
      "desc"
    )
    .limit(limit)
    .execute();

  return rows.map((b) => ({
    id: b.id,
    slug: b.slug,
    title: b.title,
    thumbnailUrl: b.thumbnailUrl,
    price: Number(b.price),
    originalPrice: Number(b.originalPrice),
    teacherName: b.teacherName,
    teacherIsVerified: !!b.teacherIsVerified,
    teacherAvatarUrl: b.teacherAvatarUrl ?? null,
    teacherTagline: b.teacherTagline ?? null,
    teacherYearsOfExperience: b.teacherYearsOfExperience ?? null,
    teacherSlug: b.teacherSlug ?? null,
    itemCount: Number(b.itemCount),
    type: "bundle",
    views: 0,
    category: null,
  }));
}

export const countSearchBundles = async (match: SearchPredicate) =>
  toCount(await bundlesBase(match).select(countAll).executeTakeFirst());

const productsBase = (match: SearchPredicate) =>
  db
    .selectFrom("digitalProducts")
    .innerJoin("teachers", "teachers.id", "digitalProducts.teacherId")
    .where("digitalProducts.status", "=", "published")
    .where("digitalProducts.isPublished", "=", true)
    .where("digitalProducts.visibility", "=", "public")
    .where(match);

export async function findSearchProducts(match: SearchPredicate, { limit, relevance }: FindOptions): Promise<SearchResultItem[]> {
  let query = productsBase(match)
    .select([
      "digitalProducts.id",
      "digitalProducts.slug",
      "digitalProducts.title",
      "digitalProducts.thumbnailUrl",
      "digitalProducts.price",
      "digitalProducts.discountPrice",
      "digitalProducts.views",
      "digitalProducts.category",
      "digitalProducts.examName",
      "digitalProducts.pageCount",
      "teachers.displayName as teacherName",
      "teachers.isVerified as teacherIsVerified",
      "teachers.avatarUrl as teacherAvatarUrl",
      "teachers.tagline as teacherTagline",
      "teachers.yearsOfExperience as teacherYearsOfExperience",
      "teachers.slug as teacherSlug",
    ])
    .select(() => [
      sql<number>`(SELECT COUNT(*) FROM digital_product_files f WHERE f.product_id = digital_products.id)`.as("fileCount"),
      sql<string | null>`(SELECT AVG(r.rating) FROM reviews r WHERE r.digital_product_id = digital_products.id)`.as("avgRating"),
      sql<number>`(SELECT COUNT(*) FROM reviews r WHERE r.digital_product_id = digital_products.id)`.as("ratingsCount"),
    ])
    .orderBy(verifiedTeacherFirst, "desc");
  if (relevance) query = query.orderBy(relevance, "desc");
  const rows = await query
    .orderBy(
      sql`(SELECT COUNT(*) FROM digital_product_purchases WHERE product_id = digital_products.id AND purchased_at > NOW() - INTERVAL '60 days')`,
      "desc"
    )
    .limit(limit)
    .execute();

  return rows.map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    thumbnailUrl: p.thumbnailUrl,
    price: Number(p.price),
    discountPrice: productDiscountPrice(p.price, p.discountPrice),
    teacherName: p.teacherName,
    teacherIsVerified: !!p.teacherIsVerified,
    teacherAvatarUrl: p.teacherAvatarUrl ?? null,
    teacherTagline: p.teacherTagline ?? null,
    teacherYearsOfExperience: p.teacherYearsOfExperience ?? null,
    teacherSlug: p.teacherSlug ?? null,
    views: Number(p.views ?? 0),
    category: p.category,
    type: "product",
    examName: p.examName ?? null,
    rating: p.avgRating != null ? Number(p.avgRating) : null,
    reviewsCount: Number(p.ratingsCount ?? 0),
    pageCount: p.pageCount ?? null,
    fileCount: Number(p.fileCount ?? 0),
  }));
}

export const countSearchProducts = async (match: SearchPredicate) =>
  toCount(await productsBase(match).select(countAll).executeTakeFirst());

const organizationsBase = (match: SearchPredicate) =>
  db.selectFrom("organizations").where("organizations.isActive", "=", true).where(match);

export async function findSearchOrganizations(match: SearchPredicate, { limit }: FindOptions): Promise<SearchOrganizationItem[]> {
  const rows = await organizationsBase(match)
    .select(["organizations.id", "organizations.name", "organizations.slug", "organizations.orgType", "organizations.logoUrl", "organizations.location"])
    .select(() => [
      sql<number>`(
        SELECT COUNT(*) FROM organization_teachers
        WHERE organization_teachers.organization_id = organizations.id
        AND organization_teachers.status = 'approved'
      )`.as("teacherCount"),
      sql<number>`(
        SELECT COUNT(*) FROM organization_follows
        WHERE organization_follows.organization_id = organizations.id
      )`.as("followerCount"),
    ])
    .orderBy(
      sql`(SELECT COUNT(*) FROM organization_follows WHERE organization_follows.organization_id = organizations.id)`,
      "desc"
    )
    .limit(limit)
    .execute();

  return rows.map((o) => ({
    id: o.id,
    name: o.name,
    slug: o.slug,
    orgType: o.orgType,
    logoUrl: o.logoUrl ?? null,
    location: o.location ?? null,
    teacherCount: Number(o.teacherCount ?? 0),
    followerCount: Number(o.followerCount ?? 0),
  }));
}

export const countSearchOrganizations = async (match: SearchPredicate) =>
  toCount(await organizationsBase(match).select(countAll).executeTakeFirst());
