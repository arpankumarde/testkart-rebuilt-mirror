import type { PagePrefetchFn } from "@floot/prefetch";
import { fetchCoursesListServer } from "../helpers/fetchCoursesListServer";
import { fetchCatalogueFeaturedServer } from "../helpers/catalogueFeatured";
import { catalogueFeaturedQueryKey } from "../helpers/catalogueFeaturedShared";
import { HUB_CACHE_SECONDS, courseHubFilters } from "../helpers/hubListingQueries";
import { listOpenLiveCourses } from "../helpers/openLiveCoursesServer";

export const prefetch: PagePrefetchFn = async ({ qc, url }) => {
  const filters = courseHubFilters(new URL(url).searchParams);
  try {
    await Promise.all([
      qc.fetchQuery({
        queryKey: ["public", "courses", filters],
        queryFn: () => fetchCoursesListServer(filters),
      }),
      // The Featured row only shows on the default view; a failure there must not cost the list.
      !filters.search && filters.sortBy === "popular"
        ? qc
            .fetchQuery({
              queryKey: catalogueFeaturedQueryKey("courses"),
              queryFn: () => fetchCatalogueFeaturedServer("courses"),
            })
            .catch((error) => console.error("Error prefetching featured courses:", error))
        : null,
      // Decides whether components/CourseHubHeader shows the All / Live switch. Same key as pages/course.live.prefetch.ts.
      qc
        .fetchQuery({
          queryKey: ["live-courses", "public", "list", { limit: 60 }],
          queryFn: () => listOpenLiveCourses({ limit: 60 }),
        })
        .catch((error) => console.error("Error prefetching open live courses:", error)),
    ]);
    return { maxAge: Math.min(HUB_CACHE_SECONDS.catalogue, HUB_CACHE_SECONDS.live) };
  } catch (error) {
    console.error("Error prefetching the course listing:", error);
    return { maxAge: 0 };
  }
};