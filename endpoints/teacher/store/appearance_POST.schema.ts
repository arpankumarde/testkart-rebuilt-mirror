import { z } from "zod";
import superjson from "superjson";
import { appearanceSchema } from "../../../helpers/storeAppearance";
import type { StoreAppearanceInfo } from "./appearance_GET.schema";

/** Only the parts sent are changed. */
export const schema = appearanceSchema;

export type InputType = z.infer<typeof schema>;

export type OutputType = StoreAppearanceInfo;

export const postTeacherStoreAppearance = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/store/appearance`, {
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