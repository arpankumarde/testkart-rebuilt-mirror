import superjson from "superjson";
import { ZodError } from "zod";
import { fetchCatalogueFeaturedServer } from "../../helpers/catalogueFeatured";
import { schema } from "./featured_GET.schema";
import { publicCacheHeaders } from "../../helpers/publicEdgeCache";

const json = (body: unknown, status = 200) =>
  new Response(superjson.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...(status === 200 ? publicCacheHeaders() : {}) },
  });

/** The admin-picked Featured row for one catalogue hub, the same for everyone, so the CDN caches it. Items that went off sale are left out. */
export async function handle(request: Request): Promise<Response> {
  try {
    const { section } = schema.parse(Object.fromEntries(new URL(request.url).searchParams));
    return json(await fetchCatalogueFeaturedServer(section));
  } catch (error) {
    if (error instanceof ZodError) {
      return json({ error: error.issues[0]?.message ?? "Invalid request" }, 400);
    }
    console.error("Error loading catalogue featured items:", error);
    return json({ error: error instanceof Error ? error.message : "An unknown error occurred" }, 500);
  }
}