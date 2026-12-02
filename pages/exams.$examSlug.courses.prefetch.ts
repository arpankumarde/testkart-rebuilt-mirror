import type { PagePrefetchFn } from "@floot/prefetch";
import { fetchExamBySlugServer } from "../helpers/fetchExamBySlugServer";
import { fetchCoursesListServer } from "../helpers/fetchCoursesListServer";
import { fetchExamProductCountsServer } from "../helpers/fetchExamProductCountsServer";
import { fetchExamContentServer } from "../helpers/fetchExamContentServer";
import { prefetchExamPageNews } from "../helpers/examNewsLatestPrefetch";
import { listOpenLiveCourses } from "../helpers/openLiveCoursesServer";

// See exams.$examSlug.mock-tests.prefetch.ts for why this exists. Mirrors
// the queryKey/filters used by CoursesBody in ExamProductListingPage.tsx.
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

    const filters = { examId: String(exam.id), sortBy: "popular" as const, page: "1", limit: "12" };
    await qc.prefetchQuery({
      queryKey: ["public", "courses", filters],
      queryFn: () => fetchCoursesListServer(filters),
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
        queryKey: ["exam-content", examSlug, "courses"],
        queryFn: () => fetchExamContentServer(examSlug, "courses"),
      }),
      prefetchExamPageNews(qc, examSlug),
      // LiveCourseSection under the list: same input and key as its useLiveCoursesQuery.
      qc.prefetchQuery({
        queryKey: ["live-courses", "public", "list", { examId: exam.id, limit: 12 }],
        queryFn: () => listOpenLiveCourses({ examId: exam.id, limit: 12 }),
      }),
    ]);
  } catch (error) {
    console.error("Error prefetching exam courses:", error);
  }

  return { maxAge: 300 };
};
