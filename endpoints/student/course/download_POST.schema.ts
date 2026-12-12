import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  courseId: z.number().int().positive(),
  lessonId: z.number().int().positive(),
});

export type InputType = z.infer<typeof schema>;
export type OutputType = { downloadUrl: string; expiresAt: string };

export async function postStudentCourseDownload(body: InputType, init?: RequestInit): Promise<OutputType> {
  const result = await fetch("/_api/student/course/download", {
    ...init, method: "POST", body: superjson.stringify(schema.parse(body)),
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const error = superjson.parse<{ error: string }>(await result.text());
    throw new Error(error.error);
  }
  return superjson.parse<OutputType>(await result.text());
}

