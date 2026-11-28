import type { OutputType as TeacherProfile } from "../endpoints/teachers/profile_GET.schema";

/**
 * Hand-picked Featured resources on a teacher's public profile. Client-safe:
 * used by the profile page, the Edit profile panel and the save endpoint.
 * The items a teacher can feature are exactly the ones their public profile
 * lists, so eligibility is read from the profile payload itself.
 */

export const MAX_FEATURED_RESOURCES = 8;

export const FEATURED_KINDS = ["course", "test", "live", "product", "bundle"] as const;
export type FeaturedKind = (typeof FEATURED_KINDS)[number];

export type FeaturedResourceRef = { kind: FeaturedKind; id: string };

export const FEATURED_KIND_LABELS: Record<FeaturedKind, string> = {
  course: "Course",
  test: "Mock test",
  live: "Live test",
  product: "Study notes",
  bundle: "Bundle",
};

export const featuredKey = (kind: FeaturedKind, id: string | number) => `${kind}:${id}`;

export type FeaturedCandidate = FeaturedResourceRef & {
  key: string;
  title: string;
  thumbnailUrl: string | null;
};

/** Every item the public profile shows, in the profile's own category order. */
export function featuredCandidates(profile: TeacherProfile): FeaturedCandidate[] {
  const make = (kind: FeaturedKind, id: string | number, title: string, thumbnailUrl?: string | null): FeaturedCandidate => ({
    kind,
    id: String(id),
    key: featuredKey(kind, id),
    title: title.trim(),
    thumbnailUrl: thumbnailUrl || null,
  });
  return [
    ...profile.courses.map((item) => make("course", item.id, item.title, item.thumbnailImageUrl)),
    ...profile.tests.map((item) => make("test", item.id, item.title, item.thumbnailUrl)),
    ...profile.liveTests.map((item) => make("live", item.id, item.title, item.thumbnailUrl)),
    ...profile.products.map((item) => make("product", item.id, item.title, null)),
    ...(profile.bundles ?? []).map((item) => make("bundle", item.id, item.title, item.thumbnailUrl)),
  ];
}