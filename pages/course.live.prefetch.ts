import type { PagePrefetchFn } from "@floot/prefetch";
import { listOpenLiveCourses } from "../helpers/openLiveCoursesServer";
import { HUB_CACHE_SECONDS } from "../helpers/hubListingQueries";

// Same input and key as useLiveCoursesQuery in pages/course.live.tsx with an empty search box.
export const prefetch: PagePrefetchFn = async ({ qc }) => {
  const input = { limit: 60 };
  try {
    await qc.fetchQuery({
      queryKey: ["live-courses", "public", "list", input],
      queryFn: () => listOpenLiveCourses(input),
    });
    return { maxAge: HUB_CACHE_SECONDS.live };
  } catch (error) {
    console.error("Error prefetching the live courses listing:", error);
    return { maxAge: 0 };
  }
};