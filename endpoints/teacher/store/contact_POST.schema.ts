import { z } from "zod";
import superjson from "superjson";
import { storeContactSchema } from "../../../helpers/storePages";
import type { StoreInfo } from "./info_GET.schema";

export const schema = storeContactSchema;

export type InputType = z.infer<typeof schema>;

export type OutputType = StoreInfo;

export const postTeacherStoreContact = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/store/contact`, {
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
