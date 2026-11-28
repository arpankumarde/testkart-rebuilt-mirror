import { z } from "zod";
import superjson from "superjson";
import { CATALOGUE_FEATURED_SECTIONS, type CatalogueFeaturedSection } from "../../../helpers/catalogueFeaturedShared";

export const schema = z.object({
  section: z.enum(CATALOGUE_FEATURED_SECTIONS),
});

export type InputType = z.infer<typeof schema>;

export type CatalogueFeaturedCandidate = {
  id: number;
  title: string;
  teacherName: string;
  thumbnailUrl: string | null;
  publicPath: string | null;
  /** Published and public, so the hub shows it. A pick that is not live is hidden until it is again. */
  isLive: boolean;
};

export type OutputType = {
  section: CatalogueFeaturedSection;
  items: CatalogueFeaturedCandidate[];
};

export const getAdminCatalogueFeaturedPicks = async (params: InputType, init?: RequestInit): Promise<OutputType> => {
  const query = new URLSearchParams(schema.parse(params));
  const result = await fetch(`/_api/admin/featured-listings/picks?${query.toString()}`, {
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