import { examNewsPublicMeta } from "./examNewsPublicMeta";
import type { ExamNewsFeedEntry } from "./examNewsPublicServer";

/* XML for the Exam News RSS feed and the Google News sitemap. */

const SITE = "https://testkart.in";
const PUBLICATION = "Testkart";

export const escapeXml = (value: string): string =>
  value
    .replace(/[\p{Cc}]/gu, (c) => (c === "\n" || c === "\t" ? c : ""))
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const storyUrl = (slug: string) => `${SITE}${examNewsPublicMeta.storyPath(slug)}`;

const imageType = (url: string) => {
  const ext = url.split("?")[0].split(".").pop()?.toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return "image/jpeg";
};

export function buildNewsSitemapXml(entries: ExamNewsFeedEntry[]): string {
  const urls = entries
    .map(
      (entry) => `
  <url>
    <loc>${escapeXml(storyUrl(entry.slug))}</loc>
    <news:news>
      <news:publication>
        <news:name>${PUBLICATION}</news:name>
        <news:language>en</news:language>
      </news:publication>
      <news:publication_date>${entry.publishedAt.toISOString()}</news:publication_date>
      <news:title>${escapeXml(entry.title)}</news:title>
    </news:news>${entry.imageUrl ? `
    <image:image>
      <image:loc>${escapeXml(entry.imageUrl)}</image:loc>
    </image:image>` : ""}
  </url>`
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${urls}
</urlset>`;
}

export function buildRssXml(entries: ExamNewsFeedEntry[]): string {
  const items = entries
    .map((entry) => {
      const url = escapeXml(storyUrl(entry.slug));
      const categories = [examNewsPublicMeta.typeLabel(entry.newsType), entry.examName]
        .filter((value): value is string => !!value)
        .map((value) => `
      <category>${escapeXml(value)}</category>`)
        .join("");
      return `
    <item>
      <title>${escapeXml(entry.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${entry.publishedAt.toUTCString()}</pubDate>${entry.summary ? `
      <description>${escapeXml(entry.summary)}</description>` : ""}${entry.authorName ? `
      <dc:creator>${escapeXml(entry.authorName)}</dc:creator>` : ""}${categories}${entry.imageUrl ? `
      <media:content url="${escapeXml(entry.imageUrl)}" medium="image" type="${imageType(entry.imageUrl)}" />` : ""}
    </item>`;
    })
    .join("");
  const lastBuild = entries[0]?.publishedAt ?? new Date();
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>Testkart Exam News</title>
    <link>${SITE}${examNewsPublicMeta.HUB_PATH}</link>
    <description>Exam notifications, admit cards, results, answer keys, syllabus updates, cut-offs and date changes.</description>
    <language>en-in</language>
    <lastBuildDate>${lastBuild.toUTCString()}</lastBuildDate>
    <atom:link href="${examNewsPublicMeta.FEED_URL}" rel="self" type="application/rss+xml" />${items}
  </channel>
</rss>`;
}