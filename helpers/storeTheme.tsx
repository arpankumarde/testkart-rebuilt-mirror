import { z } from "zod";

/*
 * The designs a teacher can pick for their website. Client-safe, so the form and the server agree.
 * TeachApp reads the choice from stores.branding.theme (its lib/theme.ts) and draws the website with
 * it. Add or rename a theme on both sides together: TeachApp ignores a name it does not know.
 */

export const STORE_THEMES = ["playful", "classic"] as const;

export type StoreTheme = (typeof STORE_THEMES)[number];

/** What TeachApp shows until the teacher picks one. */
export const DEFAULT_STORE_THEME: StoreTheme = "playful";

export const storeThemeSchema = z.object({ theme: z.enum(STORE_THEMES) });

/** The theme in stores.branding, or the default when none was picked. */
export function savedStoreTheme(branding: unknown): StoreTheme {
  const saved = storeThemeSchema.safeParse(branding);
  return saved.success ? saved.data.theme : DEFAULT_STORE_THEME;
}