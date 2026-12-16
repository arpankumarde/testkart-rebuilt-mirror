import type { PagePrefetchFn } from "@floot/prefetch";

// Code-backed marketing content must revalidate on every new release.
export const prefetch: PagePrefetchFn = async () => ({ maxAge: "untilPublish" });