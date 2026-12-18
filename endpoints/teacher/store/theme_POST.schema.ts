import { z } from "zod";
import superjson from "superjson";
import { storeThemeSchema } from "../../../helpers/storeTheme";
import type { StoreInfo } from "./info_GET.schema";

export const schema = storeThemeSchema;

export type InputType = z.infer<typeof schema>;

export type OutputType = StoreInfo;

export const postTeacherStoreTheme = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/store/theme`, {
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