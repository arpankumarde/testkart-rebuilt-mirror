import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";
import { getActiveCampaign } from "../../../helpers/teacherCampaign";
import type { OutputType } from "./status_GET.schema";

const CACHE_SECONDS = 24 * 60 * 60;

/* Whether the Creator Bonus is switched on, for the teacher sidebar and dashboard. Cached for 24 hours. */
export async function handle(request: Request): Promise<Response> {
  try {
    const { user } = await getServerUserSession(request);
    const active = user.role === "teacher" && (await getActiveCampaign(db)) !== null;
    return new Response(superjson.stringify({ active } satisfies OutputType), {
      headers: { "Cache-Control": `private, max-age=${CACHE_SECONDS}` },
    });
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: "Not authenticated" }), { status: 401 });
    }
    console.error("[creator-bonus/status]", error);
    return new Response(superjson.stringify({ error: "Could not check the bonus." }), { status: 500 });
  }
}