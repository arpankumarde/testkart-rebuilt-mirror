/**
 * CDN caching for public listing data, so in-app navigation to a hub reads an edge copy instead of
 * querying the database. Lists that can carry per-user fields (tests, courses, notes, bundles) are
 * only cached when the web asks for the anonymous copy with ?view=public: that URL never reads the
 * session, so one cached answer is right for everyone, and requests without it (the mobile app)
 * keep their personal, uncached answer.
 */
import { HUB_CACHE_SECONDS } from "./hubListingQueries";

export const PUBLIC_VIEW = "public" as const;

export const isPublicView = (request: Request) =>
  new URL(request.url).searchParams.get("view") === PUBLIC_VIEW;

/** Browsers keep a copy for a minute; the CDN serves it for edgeSeconds and refreshes it in the background. */
export const publicCacheHeaders = (edgeSeconds: number = HUB_CACHE_SECONDS.catalogue): Record<string, string> => ({
  "Cache-Control": `public, max-age=60, s-maxage=${edgeSeconds}, stale-while-revalidate=${edgeSeconds * 2}`,
});

/** Cache headers for a list response: public for the anonymous view, otherwise none. */
export const listCacheHeaders = (request: Request, edgeSeconds?: number): Record<string, string> =>
  isPublicView(request) ? publicCacheHeaders(edgeSeconds) : {};