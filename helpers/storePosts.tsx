import { hasPageText } from "./storePages";

/*
 * Rules for the posts teachers write for their own website. Client-safe, so the editor and the
 * server agree. The posts are never shown on Testkart: TeachApp reads store_posts straight from the
 * database (its lib/posts.ts) and keeps only the formatting listed in its lib/rich-text.ts.
 */

export const MAX_POSTS = 500;
export const MAX_POST_TITLE = 150;
export const MAX_POST_EXCERPT = 200;
export const MAX_POST_SLUG = 80;
export const MAX_POST_LENGTH = 200_000;

/** The upload folder for images and PDFs in posts. The server adds the store's name (helpers/storeFileKey). */
export const STORE_FILE_FOLDER = "store";
export const STORE_POST_IMAGE_MAX_MB = 2;
export const STORE_POST_PDF_MAX_MB = 40;

export const MAX_POST_COVER_ALT = 200;
export const MAX_POST_SEO_TITLE = 100;
export const MAX_POST_SEO_DESCRIPTION = 300;
export const MAX_POST_TAGS = 10;
export const MAX_POST_TAG = 30;
export const MAX_POST_TYPE_NAME = 40;
export const MAX_POST_TYPE_SLUG = 40;
export const MAX_OWN_POST_TYPES = 20;

/** The size a post's thumbnail is cropped to. */
export const POST_COVER_WIDTH = 1200;
export const POST_COVER_HEIGHT = 675;

export type StorePostType = {
  /** First part of the address: a post opens at /<slug>/<post>, and /<slug> lists them. */
  slug: string;
  name: string;
  /** The name in the website's menu. */
  label: string;
};

/**
 * The types every website had before teachers named their own. One is only offered while a post uses it.
 * TeachApp's lib/post-types.ts holds the same list; change both together.
 */
const OLD_POST_TYPES: StorePostType[] = [
  ["blog", "Blog"],
  ["exam-news", "Exam news"],
  ["current-affairs", "Current affairs"],
  ["articles", "Articles"],
  ["study-updates", "Study updates"],
  ["exam-notifications", "Exam notifications"],
].map(([slug, name]) => ({ slug, name, label: name }));

/** Addresses the website already uses, so a type cannot take them. */
const RESERVED_TYPE_SLUGS = new Set(
  `about api bundle bundles cart checkout contact course courses dashboard events forms free healthz learn legal library live
  live-courses live-tests login notes one-on-one posts privacy refunds reviews shop study-notes terms test test-series`.split(/\s+/)
);

export const isReservedTypeSlug = (slug: string) => RESERVED_TYPE_SLUGS.has(slug);

/** The types the teacher added, in stores.settings.postTypes. */
export function savedPostTypes(settings: unknown): StorePostType[] {
  const raw = (settings as { postTypes?: unknown } | null)?.postTypes;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((type) =>
    typeof type?.slug === "string" && typeof type?.name === "string" ? [{ slug: type.slug, name: type.name, label: type.name }] : []
  );
}

/** The teacher's types, after any older ones their posts still use. A renamed older type counts as their own. */
export const allPostTypes = (own: StorePostType[], used: string[]): StorePostType[] => [
  ...OLD_POST_TYPES.filter(({ slug }) => used.includes(slug) && !own.some((type) => type.slug === slug)),
  ...own,
];

/** A new post can always be a blog, even before the teacher has a type for it. */
export const DEFAULT_POST_TYPE = "blog";

/** The slug a teacher without posts starts with: their own blog type if they have one. */
export const firstPostType = (own: StorePostType[]): string =>
  own.find(({ slug, name }) => slug === DEFAULT_POST_TYPE || name.toLowerCase() === DEFAULT_POST_TYPE)?.slug ?? DEFAULT_POST_TYPE;

/** Trimmed, without a leading #, and each only once whatever its capitals. */
export function tidyTags(tags: string[]): string[] {
  const seen = new Set<string>();
  return tags.flatMap((raw) => {
    const tag = raw.trim().replace(/^#+/, "").replace(/\s+/g, " ").trim();
    if (!tag || seen.has(tag.toLowerCase())) return [];
    seen.add(tag.toLowerCase());
    return [tag];
  });
}

/** The post's address on the website. */
export const storePostPath = (slug: string, type: string) => `/${type}/${slug}`;

export type PostStatus = "published" | "scheduled" | "draft";

export const postStatus = (post: { published: boolean; publishAt: Date | null }): PostStatus =>
  post.published ? "published" : post.publishAt ? "scheduled" : "draft";

export const hasPostContent = (html: string) => hasPageText(html) || /<img\b/i.test(html);

/** Text as the last part of an address. Empty when it has no English letters or digits. */
export const toPostSlug = (text: string, max = MAX_POST_SLUG) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, max)
    .replace(/^-+|-+$/g, "");

/** Where a store's file is kept: store/<store name>/<file name>, in letters, digits and hyphens. */
export const storeFileKey = (store: string, fileName: string, suffix: string, extension: string) =>
  `${STORE_FILE_FOLDER}/${store}/${[toPostSlug(fileName.replace(/\.[^.]*$/, "")) || "file", suffix].filter(Boolean).join("-")}.${extension}`;

/** The address for a post, made from what the teacher typed or the title, and unlike any already used. */
export function freePostSlug(wanted: string, title: string, taken: string[]): string {
  const base = toPostSlug(wanted, MAX_POST_SLUG - 4) || toPostSlug(title, MAX_POST_SLUG - 4) || "post";
  const used = new Set(taken);
  let slug = base;
  for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}