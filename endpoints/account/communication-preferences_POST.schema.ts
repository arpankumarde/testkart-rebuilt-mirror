import { z } from "zod";
import superjson from "superjson";
import { PROMOTIONAL_CHANNELS } from "../../helpers/communicationPreferences";
import type { OutputType as GetOutputType } from "./communication-preferences_GET.schema";

export const schema = z
  .object({
    channel: z.enum(PROMOTIONAL_CHANNELS),
    /** true turns the channel's promotional messages back on. */
    enabled: z.boolean(),
  })
  .strict();

export type InputType = z.infer<typeof schema>;

/** The whole new state, so one switch cannot drift from the rest. */
export type OutputType = GetOutputType;

export const postCommunicationPreferences = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/account/communication-preferences`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const parsed = superjson.parse<OutputType | { error: string }>(await result.text());
  if (!result.ok || "error" in (parsed as object)) {
    throw new Error((parsed as { error?: string }).error ?? "Could not save your communication preferences.");
  }
  return parsed as OutputType;
};
