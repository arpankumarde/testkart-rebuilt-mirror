import type { PagePrefetchFn } from "@floot/prefetch";

// A real 301 for crawlers and visitors arriving from outside; the page's <Navigate> covers in-app links.
export const prefetch: PagePrefetchFn = async () => ({ redirect: { to: "/sell/study-notes-pdfs" } });