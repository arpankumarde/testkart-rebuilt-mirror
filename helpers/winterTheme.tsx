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

// The homepage and the lucky dwarf game draw their own winter scene.
const OWN_SCENE_PATH = /^\/(lucky-dwarf\/?)?$/;

/** Whether the navbar gets its winter touches (components/WinterNav): the site layer's pages plus those with their own scene. */
export function isWinterNavPath(pathname: string): boolean {
  return isWinterSitePath(pathname) || (WINTER_THEME_ENABLED && OWN_SCENE_PATH.test(pathname));
}

/** Whether SharedLayout shows the site-wide winter layer on this path. */
export function isWinterSitePath(pathname: string): boolean {
  return WINTER_THEME_ENABLED && !OWN_SCENE_PATH.test(pathname) && !EXCLUDED_PATH.test(pathname);
}
