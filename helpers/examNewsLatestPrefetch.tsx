import type { QueryClient } from "@tanstack/query-core";
import { examNewsPublicServer } from "./examNewsPublicServer";
import { examNewsPublicMeta } from "./examNewsPublicMeta";

/**
 * SSR seed for the ExamNewsLatest block, under the key useExamNewsLatest reads, so the story links
 * are in the served HTML of exam pages and the homepage. Never throws: a failure only leaves the
 * block to load on the client, it must not fail or uncache the page around it.
 */
export async function prefetchExamNewsLatest(qc: QueryClient, exam: string | undefined, limit: number): Promise<void> {
  const key = exam ? exam.toLowerCase() : undefined;
  try {
    await qc.prefetchQuery({
      queryKey: ["exam-news", "latest", key ?? "", limit],
      queryFn: () => examNewsPublicServer.fetchLatest(key, limit),
    });
  } catch (error) {
    console.error("Error prefetching latest exam news:", error);
  }
}

export const prefetchExamPageNews = (qc: QueryClient, examSlug: string) =>
  prefetchExamNewsLatest(qc, examSlug, examNewsPublicMeta.LATEST_ON_EXAM_PAGE);

export const prefetchHomepageNews = (qc: QueryClient) =>
  prefetchExamNewsLatest(qc, undefined, examNewsPublicMeta.LATEST_ON_HOMEPAGE);