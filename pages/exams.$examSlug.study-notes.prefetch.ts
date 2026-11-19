import type { PagePrefetchFn } from "@floot/prefetch";
import { fetchExamBySlugServer } from "../helpers/fetchExamBySlugServer";
import { fetchShopProductsListServer } from "../helpers/fetchShopProductsListServer";
import { fetchExamProductCountsServer } from "../helpers/fetchExamProductCountsServer";
import { fetchExamContentServer } from "../helpers/fetchExamContentServer";
import { prefetchExamPageNews } from "../helpers/examNewsLatestPrefetch";

// See exams.$examSlug.mock-tests.prefetch.ts for why this exists. Mirrors
// the queryKey/filters used by StudyNotesBody in ExamProductListingPage.tsx
// (note: examId/page/limit are numbers here, not strings, matching that
// hook's filters object exactly).
export const prefetch: PagePrefetchFn = async (ctx) => {
  const { qc, url } = ctx;
  const urlObj = new URL(url);
  const pathParts = urlObj.pathname.split("/").filter(Boolean);
  const examSlug = pathParts[pathParts.length - 2];

  if (!examSlug) return { statusCode: 404 };

  try {
    const exam = await qc.fetchQuery({
      queryKey: ["exam-detail", examSlug],
      queryFn: () => fetchExamBySlugServer(examSlug),
    });

    if (!exam) return { statusCode: 404 };

    const filters = { examId: exam.id, page: 1, limit: 12, sort: "popular" as const };
    await qc.prefetchQuery({
      queryKey: ["shop", "products", filters],
      queryFn: () => fetchShopProductsListServer(filters),
    });

    // ExamProductListingPage gates its ENTIRE render on
    // isExamFetching || isCountsFetching, so this must be prefetched too or
    // the page falls back to the top-level skeleton even with the list cached.
    await Promise.all([
      qc.prefetchQuery({
        queryKey: ["exam-products", "counts", examSlug],
        queryFn: () => fetchExamProductCountsServer(examSlug),
      }),
      // Admin-written title/description overlay read by ExamSectionLayout.
      qc.prefetchQuery({
        queryKey: ["exam-content", examSlug, "study_notes"],
        queryFn: () => fetchExamContentServer(examSlug, "study_notes"),
      }),
      prefetchExamPageNews(qc, examSlug),
    ]);
  } catch (error) {
    console.error("Error prefetching exam study notes:", error);
  }

  return { maxAge: 300 };
};
