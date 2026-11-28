import superjson from "superjson";
import { ZodError } from "zod";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { hasAdminModule } from "../../../helpers/adminPermissions";
import { CATALOGUE_FEATURED_META } from "../../../helpers/catalogueFeaturedShared";
import { loadCatalogueCandidates, loadCatalogueFeaturedIds } from "../../../helpers/catalogueFeatured";
import { schema, OutputType } from "./picks_GET.schema";

const json = (body: unknown, status = 200) =>
  new Response(superjson.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export async function handle(request: Request): Promise<Response> {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    const { section } = schema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const meta = CATALOGUE_FEATURED_META[section];
    if (!hasAdminModule(admin.permissions, [meta.adminModule])) {
      return json({ error: `Your admin account cannot manage ${meta.noun}.` }, 403);
    }

    const ids = await loadCatalogueFeaturedIds(section);
    const items = await loadCatalogueCandidates(section, { ids });
    return json({ section, items } satisfies OutputType);
  } catch (error) {
    console.error("Error loading catalogue featured picks:", error);
    if (error instanceof Error && error.name === "NotAuthenticatedError") {
      return json({ error: "Not authenticated" }, 401);
    }
    if (error instanceof Error && error.name === "ForbiddenError") {
      return json({ error: error.message }, 403);
    }
    if (error instanceof ZodError) {
      return json({ error: error.issues[0]?.message ?? "Invalid request" }, 400);
    }
    return json({ error: error instanceof Error ? error.message : "An unknown error occurred" }, 500);
  }
}