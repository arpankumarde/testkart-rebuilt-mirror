import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({ name: z.string().max(100) });

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  name: string;
  /** Why it cannot be used, or null when it is free. */
  problem: string | null;
};

export const getTeacherStoreCheckName = async (query: InputType, init?: RequestInit): Promise<OutputType> => {
  const params = new URLSearchParams({ name: query.name });
  const result = await fetch(`/_api/teacher/store/check-name?${params.toString()}`, {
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
