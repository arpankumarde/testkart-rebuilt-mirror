import superjson from "superjson";
import { ZodError } from "zod";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { hasAdminModule } from "../../../helpers/adminPermissions";
import { CATALOGUE_FEATURED_META } from "../../../helpers/catalogueFeaturedShared";
import { loadCatalogueCandidates, replaceCatalogueFeaturedIds } from "../../../helpers/catalogueFeatured";
import { schema, OutputType } from "./picks_POST.schema";

const json = (body: unknown, status = 200) =>
  new Response(superjson.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Replaces a hub's Featured row. Every pick must be on sale when it is saved. */
export async function handle(request: Request): Promise<Response> {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    const { section, itemIds } = schema.parse(superjson.parse(await request.text()));
    const meta = CATALOGUE_FEATURED_META[section];
    if (!hasAdminModule(admin.permissions, [meta.adminModule])) {
      return json({ error: `Your admin account cannot manage ${meta.noun}.` }, 403);
    }

    const items = await db.transaction().execute(async (trx) => {
      const found = await loadCatalogueCandidates(section, { ids: itemIds }, trx);
      const missing = itemIds.length - found.length;
      if (missing > 0) throw new PickError(missing === 1 ? "One pick no longer exists." : `${missing} picks no longer exist.`);
      const notLive = found.find((item) => !item.isLive);
      if (notLive) throw new PickError(`"${notLive.title}" is not published and public, so it cannot be featured.`);

      await replaceCatalogueFeaturedIds(trx, section, itemIds, admin.id);
      return found;
    });

    console.log(`Admin ${admin.id} set the ${section} Featured row to [${itemIds.join(", ")}]`);
    return json({ section, items } satisfies OutputType);
  } catch (error) {
    if (error instanceof PickError) return json({ error: error.message }, 400);
    console.error("Error saving catalogue featured picks:", error);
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

class PickError extends Error {}