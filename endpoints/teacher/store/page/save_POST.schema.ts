import { z } from "zod";
import superjson from "superjson";
import { MAX_PAGE_LENGTH } from "../../../../helpers/storePages";
import type { StoreInfo } from "../info_GET.schema";

export const schema = z.object({
  /** Null for a new page of the teacher's own. */
  kind: z.string().max(60).nullable(),
  /** Ignored for the three fixed pages. */
  title: z.string().trim().max(80, "Use a title of up to 80 characters."),
  content: z.string().max(MAX_PAGE_LENGTH, "This page is too long. Shorten it and try again."),
  published: z.boolean(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { kind: string; info: StoreInfo };

export const postTeacherStorePageSave = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/store/page/save`, {
    method: "POST",
    body: superjson.stringify(body),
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
