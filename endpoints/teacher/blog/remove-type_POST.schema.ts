import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({ slug: z.string().min(1).max(80) });

export type InputType = z.infer<typeof schema>;

export type OutputType = { success: true };

export const postTeacherBlogRemoveType = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/blog/remove-type`, {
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