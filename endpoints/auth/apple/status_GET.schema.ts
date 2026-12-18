import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type OutputType = { connected: boolean };

export const getAppleStatus = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/auth/apple/status`, { method: "GET", ...init });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error || "Could not read the Apple connection");
  }
  return superjson.parse<OutputType>(await result.text());
};
