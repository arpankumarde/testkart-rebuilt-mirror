import type { PageServerContext, PrefetchResult } from "@floot/prefetch";
import { examNewsPublicServer } from "./examNewsPublicServer";
import { examNewsPublicMeta, type ListingScope } from "./examNewsPublicMeta";
import type { InputType as ListInput } from "../endpoints/exam-news/list_GET.schema";
import { fetchExamNewsRecommendations } from "./examNewsRecommendationsServer";
import { examNewsRecommendationsKey } from "../endpoints/exam-news/recommendations_GET.schema";
import { fetchExamNewsMockTests } from "./examNewsMockTestsServer";
import { examNewsMockTestsKey } from "../endpoints/exam-news/mock-tests_GET.schema";

const CACHE_SECONDS = 300;

const NOT_FOUND: PrefetchResult = { statusCode: 404, maxAge: CACHE_SECONDS };

const isReserved = (segment: string) => (examNewsPublicMeta.RESERVED_SLUGS as readonly string[]).includes(segment);

/** A request on an untidy URL (uppercase, double or trailing slash): one 301 to the clean one. */
function normalizeRedirect(url: URL): PrefetchResult | null {
  const clean = examNewsPublicMeta.normalizePath(url.pathname);
  return clean !== url.pathname ? { redirect: { to: `${clean}${url.search}`, permanent: true } } : null;
}

/** Seeds one listing page and the sidebar; 404s a page past the end. */
async function prefetchList(ctx: PageServerContext, url: URL, scope: ListingScope, page: number): Promise<PrefetchResult> {
  const input: ListInput = { page };
  if (scope.type) input.type = scope.type;
  const q = url.searchParams.get("q")?.trim();
  if (q) input.q = q;

  try {
    const [list] = await Promise.all([
      ctx.qc.fetchQuery({ queryKey: ["exam-news", "list", input], queryFn: () => examNewsPublicServer.fetchList(input) }),
      ctx.qc.prefetchQuery({ queryKey: ["exam-news", "sidebar"], queryFn: () => examNewsPublicServer.fetchSidebar() }),
    ]);
    if (page > list.totalPages) return NOT_FOUND;
  } catch (error) {
    console.error("Error prefetching exam news:", error);
    return { maxAge: 0 };
  }
  return { maxAge: CACHE_SECONDS };
}

/*
 * SSR for the Exam News listings: the hub and /type/{type}, each with /page/{n}.
 * Query keys must match examNewsPublicKeys in helpers/useExamNewsPublic.
 */
export async function prefetchExamNewsListing(ctx: PageServerContext): Promise<PrefetchResult> {
  const url = new URL(ctx.url, "https://testkart.in");
  const redirect = normalizeRedirect(url);
  if (redirect) return redirect;

  // ["", "exam-news", ("type", type)?, ("page", n)?]
  const parts = url.pathname.split("/").slice(2);
  let scope: ListingScope = {};
  let rest = parts;
  if (parts[0] === "type") {
    const type = examNewsPublicMeta.typeFromSegment(parts[1]);
    if (!type) return NOT_FOUND;
    scope = { type };
    rest = parts.slice(2);
  }
  if (rest.length > 0 && (rest[0] !== "page" || rest.length !== 2)) return NOT_FOUND;
  const page = examNewsPublicMeta.parsePage(rest[1]);
  if (page === null) return NOT_FOUND;

  // /page/1 of any listing: one 301 to the listing's own URL.
  if (rest.length === 2 && page === 1) {
    return { redirect: { to: `${examNewsPublicMeta.listingPath(scope, page)}${url.search}`, permanent: true } };
  }

  return prefetchList(ctx, url, scope, page);
}

/** /exam-news/{slug}: a story (current or earlier slug), else 404. */
export async function prefetchExamNewsStory(ctx: PageServerContext): Promise<PrefetchResult> {
  const url = new URL(ctx.url, "https://testkart.in");
  const redirect = normalizeRedirect(url);
  if (redirect) return redirect;
  const slug = decodeURIComponent(url.pathname.split("/")[2] ?? "");
  if (!slug || isReserved(slug)) return NOT_FOUND;

  try {
    // null is cached on purpose: the client reads it as "not a story" and renders the not-found state.
    const story = await ctx.qc.fetchQuery({
      queryKey: ["exam-news", "details", slug],
      queryFn: () => examNewsPublicServer.fetchDetail(slug),
    });
    if (story) {
      // A renamed story: one 301 straight to its current URL.
      if (story.canonicalPath !== url.pathname) return { redirect: { to: story.canonicalPath, permanent: true } };
      const { slug: storySlug, exam } = story.story;
      await Promise.all([
        ctx.qc.prefetchQuery({ queryKey: examNewsMockTestsKey(storySlug), queryFn: () => fetchExamNewsMockTests(storySlug) }),
        exam && ctx.qc.prefetchQuery({ queryKey: examNewsRecommendationsKey(exam.slug), queryFn: () => fetchExamNewsRecommendations(exam.slug) }),
      ]);
      return { maxAge: CACHE_SECONDS };
    }
  } catch (error) {
    console.error("Error prefetching exam news story:", error);
    return { maxAge: 0 };
  }

  return NOT_FOUND;
}
