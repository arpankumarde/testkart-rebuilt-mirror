import { z } from "zod";
import superjson from "superjson";
import { CATALOGUE_FEATURED_SECTIONS } from "../../../helpers/catalogueFeaturedShared";
import type { CatalogueFeaturedCandidate } from "./picks_GET.schema";

export const schema = z.object({
  section: z.enum(CATALOGUE_FEATURED_SECTIONS),
  search: z.string().trim().max(120).optional(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { items: CatalogueFeaturedCandidate[] };

export const getAdminCatalogueFeaturedSearch = async (params: InputType, init?: RequestInit): Promise<OutputType> => {
  const { section, search } = schema.parse(params);
  const query = new URLSearchParams({ section });
  if (search) query.set("search", search);
  const result = await fetch(`/_api/admin/featured-listings/search?${query.toString()}`, {
    method: "GET",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};