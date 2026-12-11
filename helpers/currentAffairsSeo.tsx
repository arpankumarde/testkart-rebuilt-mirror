import { currentAffairsMeta } from "./currentAffairsMeta";
import type { PublicDigestDetail } from "../endpoints/current-affairs/details_GET.schema";

const ORIGIN = "https://testkart.in";

/** Public day titles follow the configured digest date, not a potentially stale editorial title. */
export function digestTitle(post: { title: string; contentType: string; digestDate?: string | null; language?: string }) {
  if (post.contentType !== "daily_digest" || !post.digestDate || !/^\d{4}-\d{2}-\d{2}$/.test(post.digestDate)) return post.title;
  const day = currentAffairsMeta.formatDay(post.digestDate);
  return post.language === "hi" ? `दैनिक करेंट अफेयर्स – ${day}` : `Daily Current Affairs – ${day}`;
}

/** Editorial links must resolve to actual web URLs; names without links remain visible as text. */
export function sourceUrl(value: string) {
  try {
    const url = new URL(value.trim());
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

function imageUrl(value: string) {
  return sourceUrl(value.startsWith("/") && !value.startsWith("//") ? `${ORIGIN}${value}` : value);
}

const plain = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const shorten = (s: string, max = 165) => s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, "").trimEnd()}…`;

export function digestSeo(post: PublicDigestDetail) {
  const daily = post.contentType === "daily_digest" && !!post.digestDate;
  const title = daily ? digestTitle(post) : plain(post.seoTitle || post.title);
  const topics = Array.from(new Set([...post.tags, ...post.items.flatMap(i => i.tags)].filter(t => t.kind === "topic").map(t => t.name))).slice(0, 3);
  const count = post.items.filter(i => i.headline.trim()).length;
  // The quiz goes public with its digest, including legacy quiz records.
  const quiz = !!post.quiz?.questions.length;
  const description = daily && post.language === "en"
    ? shorten(`${title}: ${count ? `${count} news ${count === 1 ? "update" : "updates"}` : "Key news"} for competitive exams${quiz ? " and a practice quiz" : ""}.${topics.length ? ` Topics: ${topics.slice(0, 2).join(", ")}.` : ""}`)
    : shorten(plain(post.seoDescription || post.summary || `${post.title} – current affairs on Testkart.`));
  const firstImage = post.items.find(i => imageUrl(i.imageUrl));
  const cover = imageUrl(post.coverImageUrl);
  const og = imageUrl(post.ogImageUrl);
  const image = og || cover || (firstImage && imageUrl(firstImage.imageUrl));
  const imageAlt = image === cover ? post.coverImageAlt : image === (firstImage && imageUrl(firstImage.imageUrl)) ? firstImage?.imageAlt : undefined;
  const images = Array.from(new Set([cover, ...post.items.map(i => imageUrl(i.imageUrl))].filter((x): x is string => !!x))).slice(0, 5);
  const citations = Array.from(new Set([...post.sources, ...post.items.flatMap(i => i.sources)].map(s => sourceUrl(s.url)).filter((x): x is string => !!x)));
  return { title, description, image, imageAlt, images, citations };
}

/** Prevent editorial text from terminating the JSON-LD script in SSR. */
export const jsonLd = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");