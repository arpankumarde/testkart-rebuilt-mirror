import { z } from "zod";
import superjson from "superjson";
import type { OutputType as HomepageSearchOutput } from "../homepage/search_GET.schema";

export const SEARCH_INTENTS = ["prepare", "tutor", "news"] as const;
export type SearchIntent = (typeof SEARCH_INTENTS)[number];

export const schema = z.object({
  q: z.string().trim().min(2, "Type at least 2 characters").max(100),
  intent: z.enum(SEARCH_INTENTS),
  limit: z.coerce.number().int().min(1).max(24).default(8),
});

export type InputType = z.input<typeof schema>;

/** Only the lists for the chosen intent are filled; the rest come back empty. Totals come from search/intents. */
export type OutputType = Pick<
  HomepageSearchOutput,
  "tests" | "courses" | "bundles" | "products" | "teachers" | "organizations" | "news"
>;

export const getSearchResults = async (input: InputType, init?: RequestInit): Promise<OutputType> => {
  const validated = schema.parse(input);
  const searchParams = new URLSearchParams({
    q: validated.q,
    intent: validated.intent,
    limit: String(validated.limit),
  });
  const result = await fetch(`/_api/search/results?${searchParams.toString()}`, {
    method: "GET",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error || "Search failed");
  }
  return superjson.parse<OutputType>(await result.text());
};
