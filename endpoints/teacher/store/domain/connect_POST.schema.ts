import { z } from "zod";
import superjson from "superjson";
import type { TeacherStoreOverview } from "../../store_GET.schema";

export const schema = z.object({ domain: z.string().max(500) });

export type InputType = z.infer<typeof schema>;

export type OutputType = TeacherStoreOverview;

export const postTeacherStoreDomainConnect = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/store/domain/connect`, {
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
