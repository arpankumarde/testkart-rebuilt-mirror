import { z } from "zod";
import superjson from "superjson";
import {
  FEATURED_KINDS,
  MAX_FEATURED_RESOURCES,
  type FeaturedResourceRef,
} from "../../../helpers/teacherFeaturedShared";

/** The full ordered list; an empty list switches the profile back to the automatic mix. */
export const schema = z.object({
  items: z
    .array(z.object({ kind: z.enum(FEATURED_KINDS), id: z.string().min(1).max(64) }))
    .max(MAX_FEATURED_RESOURCES, `You can feature up to ${MAX_FEATURED_RESOURCES} resources.`),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { featured: FeaturedResourceRef[] };

export const postTeacherFeaturedResourcesSave = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/teacher/featured-resources/save`, {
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