import type { PagePrefetchFn } from "@floot/prefetch";

export const prefetch: PagePrefetchFn = async () => ({ redirect: { to: "/sell/mock-test" } });