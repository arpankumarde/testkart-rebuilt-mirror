import { z } from "zod";
import superjson from "superjson";
import { CATALOGUE_FEATURED_SECTIONS, MAX_CATALOGUE_FEATURED } from "../../../helpers/catalogueFeaturedShared";
import type { OutputType as PicksOutput } from "./picks_GET.schema";

/** itemIds in display order; an empty list clears the Featured row. */
export const schema = z.object({
  section: z.enum(CATALOGUE_FEATURED_SECTIONS),
  itemIds: z
    .array(z.number().int().positive())
    .max(MAX_CATALOGUE_FEATURED, `Pick up to ${MAX_CATALOGUE_FEATURED}.`)
    .refine((ids) => new Set(ids).size === ids.length, "Each item can be picked once."),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = PicksOutput;

export const postAdminCatalogueFeaturedPicks = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/admin/featured-listings/picks`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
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