import { db } from "../helpers/db";
import { OutputType } from "./platform-scripts_GET.schema";
import superjson from "superjson";

/**
 * Public: the header and footer scripts every visitor's browser loads (ScriptInjector).
 * They are page content by design, so no session is needed. Cached at the CDN for an hour.
 */
export async function handle(request: Request): Promise<Response> {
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
        "Cache-Control": "public, max-age=3600, s-maxage=3600",
      },
    });
  } catch (error) {
    console.error("Failed to get platform scripts:", error);
    return new Response(superjson.stringify({ error: "Could not load scripts" }), { status: 500 });
  }
}
