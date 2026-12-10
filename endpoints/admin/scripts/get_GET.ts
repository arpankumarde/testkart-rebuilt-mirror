import { db } from "../../../helpers/db";
import { ForbiddenError, getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { OutputType } from "./get_GET.schema";
import superjson from "superjson";

/**
 * Admin read of the platform scripts, for the scripts editor (settings module).
 * Visitors' pages read them from the public platform-scripts endpoint instead.
 */
export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);
  } catch (error) {
    const status = error instanceof ForbiddenError ? 403 : 401;
    const message = error instanceof ForbiddenError ? error.message : "Not authenticated";
    return new Response(superjson.stringify({ error: message }), {
      status,
      headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    const scripts = await db
      .selectFrom("platformScripts")
      .where("id", "=", 1)
      .select(["headerScript", "footerScript"])
      .executeTakeFirst();

    const responseData: OutputType = {
      headerScript: scripts?.headerScript ?? null,
      footerScript: scripts?.footerScript ?? null,
    };

    return new Response(superjson.stringify(responseData), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Failed to get platform scripts:", error);
    return new Response(superjson.stringify({ error: "Could not load scripts" }), { status: 500 });
  }
}
