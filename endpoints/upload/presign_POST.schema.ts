import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  fileName: z.string().min(1, "File name is required"),
  contentType: z.string().min(1, "Content type is required"),
  folder: z.string().min(1, "Folder is required"),
  fileSize: z.number().int().positive("File size must be positive"),
  // "relay" asks for an upload URL on Testkart's own upload host, used after direct sends to R2 failed.
  route: z.enum(["direct", "relay"]).optional(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  presignedUrl: string;
  key: string;
  publicUrl: string;
  // The route the URL uses: "direct" when the relay was not asked for or is not set up.
  route: "direct" | "relay";
  // The URL is signed for this Content-Type, so the PUT must send exactly it (it can differ from the one asked for).
  contentType: string;
};

export const postUploadPresign = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/upload/presign`, {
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