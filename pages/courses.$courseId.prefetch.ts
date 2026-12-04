import type { PagePrefetchFn } from "@floot/prefetch";

// A real 301 to the course hub (see the page); its <Navigate> covers in-app links.
export const prefetch: PagePrefetchFn = async () => ({ redirect: { to: "/course" } });
