import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getCatalogueFeatured } from "../endpoints/catalogue/featured_GET.schema";
import { getAdminCatalogueFeaturedPicks } from "../endpoints/admin/featured-listings/picks_GET.schema";
import { postAdminCatalogueFeaturedPicks } from "../endpoints/admin/featured-listings/picks_POST.schema";
import { getAdminCatalogueFeaturedSearch } from "../endpoints/admin/featured-listings/search_GET.schema";
import { catalogueFeaturedQueryKey, type CatalogueFeaturedSection } from "./catalogueFeaturedShared";

/** The public Featured row of a hub. Prefetched on the server for the hub's default view. */
export const useCatalogueFeaturedQuery = <S extends CatalogueFeaturedSection>(section: S, enabled = true) =>
  useQuery({
    queryKey: catalogueFeaturedQueryKey(section),
    queryFn: () => getCatalogueFeatured(section),
    enabled,
    staleTime: 10 * 60 * 1000,
  });

const adminPicksKey = (section: CatalogueFeaturedSection) => ["admin", "featured-listings", "picks", section] as const;

export const useAdminCatalogueFeaturedPicksQuery = (section: CatalogueFeaturedSection, enabled: boolean) =>
  useQuery({
    queryKey: adminPicksKey(section),
    queryFn: () => getAdminCatalogueFeaturedPicks({ section }),
    enabled,
    staleTime: 0,
  });

export const useAdminCatalogueFeaturedSearchQuery = (
  section: CatalogueFeaturedSection,
  search: string,
  enabled: boolean
) =>
  useQuery({
    queryKey: ["admin", "featured-listings", "search", section, search] as const,
    queryFn: () => getAdminCatalogueFeaturedSearch({ section, search: search || undefined }),
    enabled,
    placeholderData: (previous) => previous,
    staleTime: 30 * 1000,
  });

export const useSaveCatalogueFeaturedPicksMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postAdminCatalogueFeaturedPicks,
    onSuccess: (data) => {
      queryClient.setQueryData(adminPicksKey(data.section), data);
      queryClient.invalidateQueries({ queryKey: catalogueFeaturedQueryKey(data.section) });
    },
  });
};