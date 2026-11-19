import { examNewsPublicServer } from "../../helpers/examNewsPublicServer";
import { buildRssXml } from "../../helpers/examNewsFeedXml";

const FEED_SIZE = 50;

export async function handle(_request: Request) {
  try {
    const entries = await examNewsPublicServer.fetchFeedEntries({ limit: FEED_SIZE });
    return new Response(buildRssXml(entries), {
      status: 200,
      headers: {
        "Content-Type": "application/rss+xml; charset=utf-8",
        "Cache-Control": "public, max-age=600, s-maxage=600, stale-while-revalidate=3600",
      },
    });
  } catch (error) {
    console.error("Failed to generate the Exam News feed:", error);
    return new Response("Error generating the feed", { status: 500, headers: { "Content-Type": "text/plain" } });
  }
}