/**
 * Client-safe constants for the admin-picked Featured row on the /course,
 * /mock-test and /study-notes hubs. Picks live in catalogue_featured_items.
 */

export const CATALOGUE_FEATURED_SECTIONS = ["courses", "tests", "notes"] as const;

export type CatalogueFeaturedSection = (typeof CATALOGUE_FEATURED_SECTIONS)[number];

export const MAX_CATALOGUE_FEATURED = 4;

export const CATALOGUE_FEATURED_META: Record<
  CatalogueFeaturedSection,
  { noun: string; singular: string; pagePath: string; adminModule: "courses" | "test_series" | "notes" }
> = {
  courses: { noun: "courses", singular: "course", pagePath: "/course", adminModule: "courses" },
  tests: { noun: "test series", singular: "test series", pagePath: "/mock-test", adminModule: "test_series" },
  notes: { noun: "study notes", singular: "study note", pagePath: "/study-notes", adminModule: "notes" },
};

export const catalogueFeaturedQueryKey = (section: CatalogueFeaturedSection) =>
  ["catalogue", "featured", section] as const;