import type { PagePrefetchFn } from "@floot/prefetch";
import { fetchShopProductsListServer } from "../helpers/fetchShopProductsListServer";
import { fetchCatalogueFeaturedServer } from "../helpers/catalogueFeatured";
import { catalogueFeaturedQueryKey } from "../helpers/catalogueFeaturedShared";
import { HUB_CACHE_SECONDS, studyNotesHubFilters } from "../helpers/hubListingQueries";

export const prefetch: PagePrefetchFn = async ({ qc, url }) => {
  const filters = studyNotesHubFilters(new URL(url).searchParams);
  if (!Number.isInteger(filters.page) || filters.page < 1) return { maxAge: 0 };
  try {
    await Promise.all([
      qc.fetchQuery({
        queryKey: ["shop", "products", filters],
        queryFn: () => fetchShopProductsListServer(filters),
      }),
      // The Featured row only shows on the default view; a failure there must not cost the list.
      !filters.search && filters.sort === "popular" && filters.page === 1
        ? qc
            .fetchQuery({
              queryKey: catalogueFeaturedQueryKey("notes"),
              queryFn: () => fetchCatalogueFeaturedServer("notes"),
            })
            .catch((error) => console.error("Error prefetching featured study notes:", error))
        : null,
    ]);
    return { maxAge: HUB_CACHE_SECONDS.catalogue };
  } catch (error) {
    console.error("Error prefetching the study notes listing:", error);
    return { maxAge: 0 };
  }
};