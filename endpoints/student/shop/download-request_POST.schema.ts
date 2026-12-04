import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  productId: z.number().int().positive(),
  message: z.string().trim().max(500, "Keep your message under 500 characters").optional(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { status: "pending" };

export const postStudentDownloadRequest = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/student/shop/download-request`, {
    method: "POST",
    body: superjson.stringify(schema.parse(body)),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};