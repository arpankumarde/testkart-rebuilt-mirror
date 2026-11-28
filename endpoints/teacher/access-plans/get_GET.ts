import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { loadContentState } from "../../../helpers/contentReviewQueue";
import { AccessPlanError, loadPlansForEditor } from "../../../helpers/accessPlansServer";
import { schema, OutputType } from "./get_GET.schema";

/* One item's access plans, for its editor (rules in helpers/accessPlans). */
export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId } = await getServerUserSession(request);
    if (user.role !== "teacher" && user.role !== "admin") {
      return new Response(superjson.stringify({ error: "Unauthorized" }), { status: 403 });
    }
    const url = new URL(request.url);
    const input = schema.parse({ contentType: url.searchParams.get("contentType"), contentId: url.searchParams.get("contentId") });

    const state = await loadContentState(db, input.contentType, input.contentId);
    if (!state || (user.role !== "admin" && state.teacherId !== effectiveTeacherId)) {
      return new Response(superjson.stringify({ error: "This item was not found in your account." }), { status: 404 });
    }

    const output: OutputType = await loadPlansForEditor(db, input.contentType, input.contentId);
    return new Response(superjson.stringify(output));
  } catch (error) {
    if (error instanceof AccessPlanError) {
      return new Response(superjson.stringify({ error: error.message }), { status: error.status });
    }
    console.error("Error loading access plans:", error);
    const message = error instanceof Error ? error.message : "An unknown error occurred";
    const status = error instanceof Error && error.name === "NotAuthenticatedError" ? 401 : 500;
    return new Response(superjson.stringify({ error: message }), { status });
  }
}
