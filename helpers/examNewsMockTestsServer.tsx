import { sql } from "kysely";
import { db } from "./db";
import { contentInExams } from "./contentExams";
import { cbseExamName, conductingBody, titleRelevance } from "./examNewsMockTestMatch";
import { fetchTestsListServer } from "./fetchTestsListServer";
import { itemPriceProps } from "./homepageItemUtils";
import type { TestListItem } from "../endpoints/tests/list_GET.schema";
import type { ExamNewsMockTest, OutputType } from "../endpoints/exam-news/mock-tests_GET.schema";

const SHOWN = 3;
/* Spare rows per tier, so repeats and series without a ready test can be dropped. */
const FETCHED = "9";
const SCHOOL_BOARDS = "school-board-exams";

const NONE: OutputType = { match: null, label: "", viewAllHref: "", total: 0, tests: [] };

const toCard = (t: TestListItem): ExamNewsMockTest => ({
  id: t.id,
  title: t.title,
  href: `/mock-test/${t.slug}`,
  thumbnailUrl: t.thumbnailUrl,
  teacherName: t.teacherName,
  teacherIsVerified: t.teacherIsVerified,
  totalTests: t.totalTests,
  freeTestsCount: t.freeTestsCount,
  questionCount: Number(t.actualQuestionCount),
  rating: t.rating,
  price: itemPriceProps(t.price, t.discountPrice),
});

type Candidate = { id: number; title: string; relevance: number };

/** Public series listed under any of the exams, scored by how well the title names `examName`. */
async function findCandidates(examIds: number[], examName: string): Promise<Candidate[]> {
  if (examIds.length === 0) return [];
  const rows = await db
    .selectFrom("mockTests")
    .select(["mockTests.id", "mockTests.title"])
    .where("mockTests.isPublished", "=", true)
    .where("mockTests.visibility", "=", "public")
    .where("mockTests.deletedAt", "is", null)
    .where((eb) =>
      eb.not(eb.exists(eb.selectFrom("liveTests").select("liveTests.id").whereRef("liveTests.mockTestId", "=", "mockTests.id")))
    )
    .where(contentInExams("mock_test", "mockTests.id", "mockTests.examId", examIds))
    .execute();
  return rows.map((row) => ({ ...row, relevance: titleRelevance(row.title, examName) }));
}

/** The best titles first, the catalogue's popular order within equal ones, each title once. */
async function pickCards(candidates: Candidate[]): Promise<ExamNewsMockTest[]> {
  const cards: ExamNewsMockTest[] = [];
  const seen = new Set<string>();
  const tiers = [...new Set(candidates.map((c) => c.relevance))].sort((a, b) => b - a);
  for (const tier of tiers) {
    const ids = candidates.filter((c) => c.relevance === tier).map((c) => c.id);
    const { tests } = await fetchTestsListServer({ sortBy: "popular", page: "1", limit: FETCHED }, { ids });
    for (const test of tests) {
      const key = test.title.trim().toLowerCase();
      if (!test.slug || test.totalTests === 0 || seen.has(key)) continue;
      seen.add(key);
      cards.push(toCard(test));
      if (cards.length === SHOWN) return cards;
    }
  }
  return cards;
}

/** The series listed under one exam, as the section shows them; null when it has none ready. */
async function seriesForExam(
  exam: { id: number; examName: string; examSlug: string },
  match: "exam" | "body"
): Promise<OutputType | null> {
  const label = exam.examName.trim();
  const candidates = await findCandidates([exam.id], label);
  const tests = await pickCards(candidates);
  if (tests.length === 0) return null;
  return { match, label, viewAllHref: `/exams/${exam.examSlug}/mock-tests`, total: candidates.length, tests };
}

async function findExamByName(examName: string) {
  return db.selectFrom("exams").select(["id", "examName", "examSlug"]).where("examName", "=", examName).executeTakeFirst();
}

async function examIdsForBody(body: string): Promise<number[]> {
  const exams = await db
    .selectFrom("exams")
    .leftJoin("examCategories", "examCategories.id", "exams.categoryId")
    .select("exams.id")
    .where(sql<boolean>`split_part(btrim(exams.exam_name), ' ', 1) = ${body}`)
    .where(sql<boolean>`exam_categories.category_slug IS DISTINCT FROM ${SCHOOL_BOARDS}`)
    .execute();
  return exams.map((exam) => exam.id);
}

/**
 * The mock test series an Exam News story shows: those listed under its own exam, else those for
 * any exam of the same conducting body whose title names that body. A story with neither shows
 * none, never unrelated series. School boards also run teacher recruitment, so their stories skip
 * the body match; one that links to CBSE shows the CBSE series for the same class.
 */
export async function fetchExamNewsMockTests(slug: string): Promise<OutputType> {
  const story = await db
    .selectFrom("examNewsPosts as p")
    .leftJoin("exams as e", "e.id", "p.examId")
    .leftJoin("examCategories as c", "c.id", "e.categoryId")
    .select(["p.title", "p.body", "p.officialSourceUrl", "p.examId", "e.examName", "e.examSlug", "c.categorySlug"])
    .where("p.status", "=", "published")
    .where("p.slug", "=", slug)
    .executeTakeFirst();
  if (!story) return NONE;

  if (story.examId && story.examName && story.examSlug) {
    const own = await seriesForExam({ id: story.examId, examName: story.examName, examSlug: story.examSlug }, "exam");
    if (own) return own;
    if (story.categorySlug === SCHOOL_BOARDS) {
      const cbseName = cbseExamName(story.examName, `${story.officialSourceUrl ?? ""} ${story.body}`);
      const cbse = cbseName ? await findExamByName(cbseName) : undefined;
      return (cbse && (await seriesForExam(cbse, "body"))) || NONE;
    }
  }

  const body = conductingBody(story.examName ?? story.title);
  if (!body) return NONE;
  const candidates = (await findCandidates(await examIdsForBody(body), story.examName ?? body)).filter(
    (c) => titleRelevance(c.title, body) > 0
  );
  const tests = await pickCards(candidates);
  if (tests.length === 0) return NONE;
  return { match: "body", label: body, viewAllHref: `/mock-test?search=${encodeURIComponent(body)}`, total: candidates.length, tests };
}