import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  teacherId: z.coerce.number().int().positive(),
});

export type InputType = z.infer<typeof schema>;

/** actual: real follow rows. override: admin-set count, null when none. effective: what the public site shows. */
export type OutputType = {
  teacherId: number;
  actual: number;
  override: number | null;
  effective: number;
};

export const getAdminTeacherFollowerCount = async (query: InputType, init?: RequestInit): Promise<OutputType> => {
  const params = new URLSearchParams({ teacherId: String(query.teacherId) });
  const result = await fetch(`/_api/admin/teachers/follower-count?${params.toString()}`, {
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