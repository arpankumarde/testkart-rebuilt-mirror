/**
 * Winter / Christmas theme switch. When false, every page renders exactly as
 * it does without the theme.
 * Homepage: components/WinterHeroOverlay, components/WinterSection and
 * WinterPageSnow (components/WinterSnowfall), wired in pages/_index.
 * Other public pages: components/WinterSiteLayer, wired in SharedLayout.
 */
export const WINTER_THEME_ENABLED = true;

// Flows where decoration would get in the way: test taking, results, payment.
const EXCLUDED_PATH = /^\/(admin|teacher|cart|checkout|payment)(\/|$)|\/(portal|live-portal)\/|\/results$/;

/** Whether SharedLayout shows the site-wide winter layer on this path (the homepage has its own). */
export function isWinterSitePath(pathname: string): boolean {
  return WINTER_THEME_ENABLED && pathname !== "/" && !EXCLUDED_PATH.test(pathname);
}
