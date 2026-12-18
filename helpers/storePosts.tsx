import { hasPageText } from "./storePages";

/*
 * Rules for the blog posts teachers write for their own website. Client-safe, so the editor and the
 * server agree. The posts are never shown on Testkart: TeachApp reads store_posts straight from the
 * database (its lib/posts.ts) and keeps only the formatting listed in its lib/rich-text.ts.
 */

export const MAX_POSTS = 500;
export const MAX_POST_TITLE = 150;
export const MAX_POST_EXCERPT = 200;
export const MAX_POST_SLUG = 80;
export const MAX_POST_LENGTH = 200_000;
export const MAX_CATEGORIES = 50;
/** Matches the check on store_post_categories.name. */
export const MAX_CATEGORY_NAME = 50;

/** The upload folder for images and PDFs in posts. The server adds the store's name (helpers/storeFileKey). */
export const STORE_FILE_FOLDER = "store";
export const STORE_POST_IMAGE_MAX_MB = 2;
export const STORE_POST_PDF_MAX_MB = 40;

/** The post's address on the website. */
export const storePostPath = (slug: string) => `/blog/${slug}`;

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