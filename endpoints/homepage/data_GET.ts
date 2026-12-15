import { OutputType } from "./data_GET.schema";
import superjson from "superjson";
import { homepageFetchTopMockTests } from "../../helpers/homepageFetchTopMockTests";
import { homepageFetchPopularCourses } from "../../helpers/homepageFetchPopularCourses";
import { homepageFetchFeaturedCourses } from "../../helpers/homepageFetchFeaturedCourses";
import { homepageFetchPopularNotes } from "../../helpers/homepageFetchPopularNotes";
import { homepageFetchLiveSpotlight } from "../../helpers/homepageFetchLiveSpotlight";
import { fetchPopularTeachers } from "../../helpers/homepageFetchPopularTeachers";
import { homepageFetchTopExamCounts } from "../../helpers/homepageFetchTopExamCounts";
import { isLuckyDwarfLive } from "../../helpers/luckyDwarfLiveServer";
import { publicCacheHeaders } from "../../helpers/publicEdgeCache";
import { HUB_CACHE_SECONDS } from "../../helpers/hubListingQueries";

/** The homepage rails and exam counts: the same for everyone, so the CDN serves them as long as the homepage HTML. */
export async function handle(request: Request) {
  try {
    // Execute all section fetches in parallel
    const [
      topMockTests,
      popularCourses,
      featuredCourses,
      popularNotes,
      liveTestSpotlight,
      popularTeachers,
      topExamCounts,
      luckyDwarfLive,
    ] = await Promise.all([
      homepageFetchTopMockTests().catch((e) => { console.error("Top mock tests fetch failed", e); return []; }),
      homepageFetchPopularCourses().catch((e) => { console.error("Popular courses fetch failed", e); return []; }),
      homepageFetchFeaturedCourses().catch((e) => { console.error("Featured courses fetch failed", e); return []; }),
      homepageFetchPopularNotes().catch((e) => { console.error("Popular notes fetch failed", e); return []; }),
      homepageFetchLiveSpotlight().catch((e) => { console.error("Live spotlight fetch failed", e); return []; }),
      fetchPopularTeachers().catch((e) => { console.error("Popular teachers fetch failed", e); return []; }),
      homepageFetchTopExamCounts().catch((e) => { console.error("Top exam counts fetch failed", e); return {}; }),
      isLuckyDwarfLive().catch((e) => { console.error("Lucky dwarf check failed", e); return false; }),
    ]);

    return new Response(
      superjson.stringify({
        topMockTests,
        popularCourses,
        featuredCourses,
        popularNotes,
        liveTestSpotlight,
        popularTeachers,
        topExamCounts,
        luckyDwarfLive,
      } satisfies OutputType),
      { headers: publicCacheHeaders(HUB_CACHE_SECONDS.home) }
    );
  } catch (error) {
    console.error("Failed to fetch homepage data:", error);
    const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(
      superjson.stringify({ error: "Failed to fetch homepage data.", details: errorMessage }),
      { status: 500 }
    );
  }
}
