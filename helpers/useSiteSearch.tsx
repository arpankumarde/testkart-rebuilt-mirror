import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getSearchIntents } from "../endpoints/search/intents_GET.schema";
import { getSearchResults, type SearchIntent } from "../endpoints/search/results_GET.schema";

export const MIN_SEARCH_LENGTH = 2;

const searchable = (query: string) => query.trim().length >= MIN_SEARCH_LENGTH;

export const useSearchIntents = (query: string, options?: { keepPrevious?: boolean }) =>
  useQuery({
    queryKey: ["search-intents", query.trim().toLowerCase()],
    queryFn: () => getSearchIntents({ q: query.trim() }),
    enabled: searchable(query),
    staleTime: 60 * 1000,
    placeholderData: options?.keepPrevious ? keepPreviousData : undefined,
  });

export const useSearchResults = (query: string, intent: SearchIntent | null, limit: number) =>
  useQuery({
    queryKey: ["search-results", query.trim().toLowerCase(), intent, limit],
    queryFn: () => getSearchResults({ q: query.trim(), intent: intent!, limit }),
    enabled: searchable(query) && intent !== null,
    staleTime: 60 * 1000,
  });
