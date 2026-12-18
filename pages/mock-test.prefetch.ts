import type { PagePrefetchFn } from "@floot/prefetch";
import { fetchTestsListServer } from "../helpers/fetchTestsListServer";
import { fetchCatalogueFeaturedServer } from "../helpers/catalogueFeatured";
import { catalogueFeaturedQueryKey } from "../helpers/catalogueFeaturedShared";
import { HUB_CACHE_SECONDS, mockTestHubFilters } from "../helpers/hubListingQueries";
import { currentAffairsPublicServer } from "../helpers/currentAffairsPublicServer";
import { quizCatalogueFilters } from "../helpers/currentAffairsMockTests";

export const prefetch: PagePrefetchFn = async ({ qc, url }) => {
  const filters = mockTestHubFilters(new URL(url).searchParams);
  const onlyQuizzes = new URL(url).searchParams.get("category") === "current-affairs";
  const quizFilters = quizCatalogueFilters(1, onlyQuizzes, filters.search);
  try {
    await Promise.all([
      !onlyQuizzes ? qc.fetchQuery({
        queryKey: ["tests", "list", filters],
        queryFn: () => fetchTestsListServer(filters),
      }) : null,
      onlyQuizzes ? qc.prefetchQuery({ queryKey: ["current-affairs", "list", quizFilters], queryFn: () => currentAffairsPublicServer.fetchList(quizFilters) }) : null,
      // The Featured row only shows on the default view; a failure there must not cost the list.
      !onlyQuizzes && !filters.search && filters.sortBy === "popular"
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