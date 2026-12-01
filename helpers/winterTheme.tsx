/**
 * Winter / Christmas theme switch. When false, every page renders exactly as
 * it does without the theme.
 * Homepage: components/WinterHeroOverlay, components/WinterSection and
 * WinterPageSnow (components/WinterSnowfall), wired in pages/_index.
 * Other public pages: components/WinterSiteLayer, wired in SharedLayout.
 */
// While the site layer shows, SharedLayout sets data-winter on its container;
// pages use it to drop their cream page or hero fill so snow shows through.
// The cart page adds its own touches from components/WinterCart.
export const WINTER_THEME_ENABLED = true;

// Flows where decoration would get in the way: test taking, results, checkout and payment.
const EXCLUDED_PATH = /^\/(admin|teacher|checkout|payment)(\/|$)|\/(portal|live-portal)\/|\/results$/;

/** Whether the navbar gets its winter touches (components/WinterNav): the site layer's pages plus the homepage. */
export function isWinterNavPath(pathname: string): boolean {
  return isWinterSitePath(pathname) || (WINTER_THEME_ENABLED && pathname === "/");
}

/** Whether SharedLayout shows the site-wide winter layer on this path (the homepage has its own). */
export function isWinterSitePath(pathname: string): boolean {
  return WINTER_THEME_ENABLED && pathname !== "/" && !EXCLUDED_PATH.test(pathname);
}
