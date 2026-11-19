import { examNewsPublicServer } from "../helpers/examNewsPublicServer";
import { buildNewsSitemapXml } from "../helpers/examNewsFeedXml";

/*
 * Google News sitemap: Exam News stories published in the last 48 hours (Google reads only those),
 * at most 1,000. Small and short-cached, so new stories are picked up within minutes rather than
 * waiting for the main /_api/sitemap, which lists every story but is cached for an hour.
 */
export async function handle(_request: Request) {
  try {
    const entries = await examNewsPublicServer.fetchFeedEntries({ limit: 1000, sinceHours: 48 });
    return new Response(buildNewsSitemapXml(entries), {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=600, s-maxage=600, stale-while-revalidate=3600",
      },
    });
  } catch (error) {
    console.error("Failed to generate the news sitemap:", error);
    return new Response("Error generating the news sitemap", { status: 500, headers: { "Content-Type": "text/plain" } });
  }
}