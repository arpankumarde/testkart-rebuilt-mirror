import { z } from "zod";
import superjson from "superjson";
import type { CourseListItem } from "../courses/list_GET.schema";
import type { TestListItem } from "../tests/list_GET.schema";
import type { OutputType as ShopListOutput } from "../shop/list_GET.schema";
import { CATALOGUE_FEATURED_SECTIONS, type CatalogueFeaturedSection } from "../../helpers/catalogueFeaturedShared";

export const schema = z.object({
  section: z.enum(CATALOGUE_FEATURED_SECTIONS),
});

export type InputType = z.infer<typeof schema>;

/** Each section's items use the same shape as that hub's list endpoint, so the page renders them with its own card. */
export type CatalogueFeaturedItems = {
  courses: CourseListItem[];
  tests: TestListItem[];
  notes: ShopListOutput["products"];
};

export type OutputType<S extends CatalogueFeaturedSection = CatalogueFeaturedSection> = {
  section: S;
  items: CatalogueFeaturedItems[S];
};

export const getCatalogueFeatured = async <S extends CatalogueFeaturedSection>(
  section: S,
  init?: RequestInit
): Promise<OutputType<S>> => {
  const params = new URLSearchParams(schema.parse({ section }));
  const result = await fetch(`/_api/catalogue/featured?${params.toString()}`, {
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
  return superjson.parse<OutputType<S>>(await result.text());
};