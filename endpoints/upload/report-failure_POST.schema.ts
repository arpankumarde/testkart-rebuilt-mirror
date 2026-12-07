import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  reason: z.enum(["network", "stalled", "interrupted", "rejected", "read"]),
  status: z.number().int().min(0).max(999),
  route: z.enum(["direct", "relay"]),
  folder: z.string().max(200),
  contentType: z.string().max(100),
  fileSize: z.number().int().min(0),
  online: z.boolean(),
  connectionType: z.string().max(20).nullable(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { ok: true };

export const postUploadReportFailure = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/upload/report-failure`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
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
