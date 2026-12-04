import { SORT_VALUES } from "../endpoints/experts/list_GET.schema";
import type { ExpertSortValue } from "../endpoints/experts/list_GET.schema";

const ITEMS_PER_PAGE = 20;

export const EXPERIENCE_OPTIONS = [1, 3, 5, 10] as const;
export const RATING_OPTIONS = [4, 4.5] as const;

const cleanPrice = (value: string | null) => {
  if (!value) return "";
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? String(n) : "";
};

const cleanChoice = (value: string | null, allowed: readonly number[]) => {
  const n = Number(value);
  return allowed.includes(n) ? n : 0;
};

/** The Recommended shuffle changes every 10 minutes unless the visitor reshuffles. */
export const bucketSeed = () => Math.floor(Date.now() / (10 * 60 * 1000));

export const randomSeed = () => Math.floor(Math.random() * 2147483646) + 1;

/**
 * Reads the tutor directory's state from its URL (/expert?search=&minPrice=&maxPrice=&verified=1
 * &subject=&lang=Hindi,English&exp=3&rating=4&seed=&sort=&page=) and builds the list query from
 * it. Shared by pages/expert.tsx and pages/expert.prefetch.ts, so the server render fills exactly
 * the query the page reads. `liveSearch` is the page's debounced search box; it starts equal to
 * the URL's search. `defaultSeed` is the shuffle seed used when the URL has none.
 */
export function expertsDirectoryQuery(searchParams: URLSearchParams, liveSearch?: string, defaultSeed: number = bucketSeed()) {
  const urlSearch = searchParams.get("search") || "";
  const search = liveSearch ?? urlSearch;
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const rawSort = searchParams.get("sort");
  const sortBy: ExpertSortValue = (SORT_VALUES as readonly string[]).includes(rawSort ?? "")
    ? (rawSort as ExpertSortValue)
    : "recommended";
  const minPrice = cleanPrice(searchParams.get("minPrice"));
  const maxPrice = cleanPrice(searchParams.get("maxPrice"));
  const verifiedOnly = searchParams.get("verified") === "1";
  const subject = (searchParams.get("subject") || "").trim().slice(0, 120);
  const languages = (searchParams.get("lang") || "")
    .split(",")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 10);
  const minExperience = cleanChoice(searchParams.get("exp"), EXPERIENCE_OPTIONS);
  const minRating = cleanChoice(searchParams.get("rating"), RATING_OPTIONS);
  const rawSeed = parseInt(searchParams.get("seed") || "", 10);
  const urlSeed = Number.isFinite(rawSeed) && rawSeed >= 0 && rawSeed <= 2147483647 ? rawSeed : null;
  const seed = sortBy === "recommended" ? (urlSeed ?? defaultSeed) : null;
  const languagesParam = languages.join(",");
  const hasFilters = !!(
    minPrice ||
    maxPrice ||
    verifiedOnly ||
    urlSearch ||
    subject ||
    languages.length ||
    minExperience ||
    minRating
  );

  return {
    urlSearch,
    page,
    sortBy,
    minPrice,
    maxPrice,
    verifiedOnly,
    subject,
    languages,
    minExperience,
    minRating,
    seed,
    hasFilters,
    /** Any search, filter or non-default sort: such URLs are noindex and canonical to /expert. */
    isFiltered: hasFilters || sortBy !== "recommended",
    queryKey: [
      "experts",
      "list",
      search,
      minPrice,
      maxPrice,
      verifiedOnly,
      subject,
      languagesParam,
      minExperience,
      minRating,
      seed,
      sortBy,
      page,
    ] as const,
    input: {
      search: search || undefined,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      verifiedOnly: verifiedOnly || undefined,
      subject: subject || undefined,
      languages: languagesParam || undefined,
      minExperience: minExperience || undefined,
      minRating: minRating || undefined,
      seed: seed ?? undefined,
      sortBy,
      page,
      limit: ITEMS_PER_PAGE,
    },
  };
}
