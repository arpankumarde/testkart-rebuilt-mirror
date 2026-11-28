import superjson from "superjson";
import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { loadAccessState, loadItemPlans } from "../../helpers/accessPlansServer";
import { NO_ACCESS } from "../../helpers/accessPlans";
import { schema, OutputType } from "./item_GET.schema";

/* An item's access plans for its public page, plus the signed-in student's access to it. */
export async function handle(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const input = schema.parse({ contentType: url.searchParams.get("contentType"), contentId: url.searchParams.get("contentId") });

    const plans = await loadItemPlans(db, input.contentType, input.contentId);
    let access = NO_ACCESS;
    try {
      const { user } = await getServerUserSession(request);
      access = await loadAccessState(db, input.contentType, user.id, input.contentId);
    } catch {
      // Signed out: no access to report.
    }

    const output: OutputType = { plans, access };
    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("Error loading item access plans:", error);
    const message = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: message }), { status: 400 });
  }
}
