import type { PagePrefetchFn } from "@floot/prefetch";
import { fetchNewsDetailServer } from "../helpers/fetchNewsDetailServer";
import { isNotFoundError } from "../helpers/isNotFoundError";

// The prefetch context carries no route params, so the slug comes from the URL like every other detail prefetch.
export const prefetch: PagePrefetchFn = async ({ qc, url }) => {
  const segment = new URL(url, "https://testkart.in").pathname.split("/").filter(Boolean).pop();
  const slug = segment ? decodeURIComponent(segment) : "";
  if (!slug || slug === "press") return { statusCode: 404, maxAge: 300 };

  try {
    const data = await qc.fetchQuery({
      queryKey: ["news", "details", slug],
      queryFn: () => fetchNewsDetailServer(slug),
    });

    // The slug was renamed and this request came in on a retired one - send
    // crawlers and readers to the canonical URL instead of serving the same
    // article under two addresses.
    if (data.item.slug !== slug) {
      return { redirect: { to: `/press/${encodeURIComponent(data.item.slug)}`, permanent: true } };
    }

    return { maxAge: 300 };
  } catch (error) {
    if (isNotFoundError(error)) return { statusCode: 404, maxAge: 300 };
    console.error("Error prefetching press coverage:", error);
    // Not cached, so a transient database failure is not served to every visitor for five minutes.
    return { maxAge: 0 };
  }
};
