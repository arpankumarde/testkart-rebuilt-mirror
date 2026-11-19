import { z } from "zod";
import superjson from "superjson";
import type { PromotionalPreferences } from "../../helpers/communicationPreferences";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  /** true means the account still receives that channel's promotional messages. */
  promotional: PromotionalPreferences;
  /** Which account the switches belong to - the copy differs for the two. */
  role: "student" | "teacher";
  /** SMS and WhatsApp need a number on the account; the card says so when there is none. */
  hasMobileNumber: boolean;
};

export const getCommunicationPreferences = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/account/communication-preferences`, {
    method: "GET",
    ...init,
    headers: { ...(init?.headers ?? {}) },
  });
  const body = superjson.parse<OutputType | { error: string }>(await result.text());
  if (!result.ok || "error" in (body as object)) {
    throw new Error((body as { error?: string }).error ?? "Could not load your communication preferences.");
  }
  return body as OutputType;
};
