import { z } from "zod";
import superjson from "superjson";
import type { StoreAppearance, StoreContents } from "../../../helpers/storeAppearance";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

/** How the website presents its content, and what it has to present. */
export type StoreAppearanceInfo = StoreAppearance & { contents: StoreContents };

export type OutputType = StoreAppearanceInfo;

export const getTeacherStoreAppearance = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/store/appearance`, {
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