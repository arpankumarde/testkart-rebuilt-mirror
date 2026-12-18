/**
 * The first-page queries of the public listing hubs (/mock-test, /course, /study-notes), shared by
 * each page's prefetch so the server HTML carries the item grid and the client hydrates from it.
 * Each builder must produce the exact filters its page sends on first render.
 */

// Seconds the CDN may serve a hub's server HTML. Hubs are anonymous (no session on the server).
export const HUB_CACHE_SECONDS = {
  catalogue: 1800,
  home: 900,
  live: 600,
} as const;

const pickSort = <T extends string>(sorts: readonly T[], raw: string | null, fallback: T): T =>
  raw !== null && (sorts as readonly string[]).includes(raw) ? (raw as T) : fallback;

const MOCK_TEST_SORTS = ["newest", "price_asc", "price_desc", "popular", "rating"] as const;
const COURSE_SORTS = ["newest", "price_asc", "price_desc", "popular"] as const;
const STUDY_NOTE_SORTS = ["newest", "popular", "price_asc", "price_desc"] as const;

// pages/mock-test.tsx: sort and search from the URL, page 1 of 12.
export const mockTestHubFilters = (params: URLSearchParams) => ({
  sortBy: pickSort(MOCK_TEST_SORTS, params.get("sort"), "popular"),
  diversity: !params.get("search") && pickSort(MOCK_TEST_SORTS, params.get("sort"), "popular") === "popular" && params.get("category") !== "current-affairs" ? "hub" as const : undefined,
  search: params.get("search") || undefined,
  page: "1",
  limit: "12",
});

// pages/course.tsx: sort and search from the URL, page 1 of 12.
export const courseHubFilters = (params: URLSearchParams) => ({
  sortBy: pickSort(COURSE_SORTS, params.get("sort"), "popular"),
  search: params.get("search") || undefined,
  page: "1",
  limit: "12",
});

// pages/study-notes.tsx: sort, page and search from the URL, 50 per page. An unknown sort falls
// back to the default (crawlers and link cleaners send values like "_removed_").
export const studyNotesHubFilters = (params: URLSearchParams) => ({
  sort: pickSort(STUDY_NOTE_SORTS, params.get("sort"), "popular"),
  page: parseInt(params.get("page") || "1"),
  limit: 50,
  search: params.get("search") || undefined,
});