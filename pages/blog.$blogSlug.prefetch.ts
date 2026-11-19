import type { PagePrefetchFn } from "@floot/prefetch";
import { fetchBlogPostDetailServer } from "../helpers/fetchBlogPostDetailServer";
import { isNotFoundError } from "../helpers/isNotFoundError";
import { examNewsPublicServer } from "../helpers/examNewsPublicServer";
import { examNewsPublicMeta } from "../helpers/examNewsPublicMeta";
import { prefetchExamNewsLatest } from "../helpers/examNewsLatestPrefetch";

export const prefetch: PagePrefetchFn = async ({ qc, url }) => {
  const slug = new URL(url).pathname.split("/").filter(Boolean).pop();
  if (!slug) return { statusCode: 404, maxAge: 300 };

  try {
    await Promise.all([
      qc.fetchQuery({
        queryKey: ["public", "blog", "post", slug],
        queryFn: () => fetchBlogPostDetailServer(slug),
      }),
      // "Latest exam news" block under the article (ExamNewsLatest).
      prefetchExamNewsLatest(qc, undefined, examNewsPublicMeta.LATEST_ON_EXAM_PAGE),
    ]);
    return { maxAge: 300 };
  } catch (error) {
    // A post moved to Exam News keeps its slug there: send its old blog URL to the story.
    // Other missing and unpublished posts render NotFoundState; crawlers get a real 404.
    if (isNotFoundError(error)) {
      const storySlug = await examNewsPublicServer.findPublishedSlug(slug).catch(() => null);
      if (storySlug) return { redirect: { to: examNewsPublicMeta.storyPath(storySlug), permanent: true } };
      return { statusCode: 404, maxAge: 300 };
    }
    console.error("Error prefetching blog post:", error);
    // Not cached, so a transient database failure is not served to every visitor for five minutes.
    return { maxAge: 0 };
  }
};