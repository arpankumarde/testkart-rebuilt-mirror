import type { PagePrefetchFn } from "@floot/prefetch";
import { fetchTestsListServer } from "../helpers/fetchTestsListServer";
import { fetchCatalogueFeaturedServer } from "../helpers/catalogueFeatured";
import { catalogueFeaturedQueryKey } from "../helpers/catalogueFeaturedShared";
import { HUB_CACHE_SECONDS, mockTestHubFilters } from "../helpers/hubListingQueries";

export const prefetch: PagePrefetchFn = async ({ qc, url }) => {
  const filters = mockTestHubFilters(new URL(url).searchParams);
  try {
    await Promise.all([
      qc.fetchQuery({
        queryKey: ["tests", "list", filters],
        queryFn: () => fetchTestsListServer(filters),
      }),
      // The Featured row only shows on the default view; a failure there must not cost the list.
      !filters.search && filters.sortBy === "popular"
        ? qc
            .fetchQuery({
              queryKey: catalogueFeaturedQueryKey("tests"),
              queryFn: () => fetchCatalogueFeaturedServer("tests"),
            })
            .catch((error) => console.error("Error prefetching featured test series:", error))
        : null,
    ]);
    return { maxAge: HUB_CACHE_SECONDS.catalogue };
  } catch (error) {
    console.error("Error prefetching the mock test listing:", error);
    return { maxAge: 0 };
  }
};