import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type OutputType = {
  headerScript: string | null;
  footerScript: string | null;
};

/**
 * Public read of the site-wide header and footer scripts (analytics tags) that ScriptInjector
 * adds to every page. Editing them stays behind the admin endpoints in admin/scripts/*.
 */
export const getPlatformScripts = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/platform-scripts`, {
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
