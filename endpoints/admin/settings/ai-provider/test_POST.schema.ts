import { z } from "zod";
import superjson from "superjson";

/** Sends one short question to Sonnet and to Haiku with no fallback, to check the key and the credits. */
export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type OutputType = { replies: { label: string; text: string; ms: number }[] };

export const postAdminAiProviderTest = async (body: InputType = {}, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/settings/ai-provider/test`, {
    method: "POST",
    body: superjson.stringify(schema.parse(body)),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const parsed = superjson.parse<OutputType | { error: string }>(await result.text());
  if (!result.ok || "error" in parsed) {
    throw new Error("error" in parsed ? parsed.error : "The test failed");
  }
  return parsed;
};