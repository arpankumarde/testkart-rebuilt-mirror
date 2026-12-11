import { db } from "./db";
import { fetchCoursesListServer } from "./fetchCoursesListServer";
import { fetchTestsListServer } from "./fetchTestsListServer";
import { fetchShopProductsListServer } from "./fetchShopProductsListServer";
import { itemPriceProps } from "./homepageItemUtils";
import type { OutputType, RecommendedProduct } from "../endpoints/exam-news/recommendations_GET.schema";

const LIMIT = 3;

/** Uses exact exam IDs, including secondary exam associations, in the public catalogue queries.
 * Never fall back to hot exams, search title matches, or unfiltered products. */
export async function fetchExamNewsRecommendations(examSlug: string): Promise<OutputType> {
  const exam = await db.selectFrom("exams").select("id").where("examSlug", "=", examSlug).executeTakeFirst();
  if (!exam) return { exam: examSlug, products: [] };
  const examId = String(exam.id);
  const queues = await Promise.all([
    fetchCoursesListServer({ examId, sortBy: "popular", page: "1", limit: "3" }).then(data => data.courses.map((p): RecommendedProduct => ({
      id: p.id, kind: "course", title: p.title, href: `/course/${p.slug}`, thumbnailUrl: p.thumbnailImageUrl || p.thumbnailUrl,
      teacherName: p.teacherName, price: itemPriceProps(p.price, p.discountPrice, p.couponOffer ?? null),
    }))).catch(error => { console.error("Exam news courses:", error); return []; }),
    fetchTestsListServer({ examId, sortBy: "popular", page: "1", limit: "3" }).then(data => data.tests.map((p): RecommendedProduct => ({
      id: p.id, kind: "test", title: p.title, href: `/mock-test/${p.slug}`, thumbnailUrl: p.thumbnailUrl,
      teacherName: p.teacherName, price: itemPriceProps(p.price, p.discountPrice),
    }))).catch(error => { console.error("Exam news tests:", error); return []; }),
    fetchShopProductsListServer({ examId: exam.id, sort: "popular", page: 1, limit: 3 }).then(data => data.products.map((p): RecommendedProduct => ({
      id: p.id, kind: "notes", title: p.title, href: `/study-notes/${p.slug}`, thumbnailUrl: p.thumbnailUrl,
      teacherName: p.teacherName, price: itemPriceProps(p.price, p.discountPrice),
    }))).catch(error => { console.error("Exam news notes:", error); return []; }),
  ]);
  const products: RecommendedProduct[] = [];
  // Round robin by type so a course, a test and notes appear together when available.
  for (let round = 0; round < LIMIT && products.length < LIMIT; round++) {
    for (const queue of queues) {
      if (queue[round] && products.length < LIMIT) products.push(queue[round]);
    }
  }
  return { exam: examSlug, products };
}