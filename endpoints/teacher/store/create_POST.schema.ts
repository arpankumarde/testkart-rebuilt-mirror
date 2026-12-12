import { z } from "zod";
import superjson from "superjson";
import type { TeacherStoreOverview } from "../store_GET.schema";

export const schema = z.object({ name: z.string().max(100) });

export type InputType = z.infer<typeof schema>;

export type OutputType = TeacherStoreOverview;

export const postTeacherStoreCreate = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/store/create`, {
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
