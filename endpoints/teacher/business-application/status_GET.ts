import superjson from "superjson";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";
import { getLatestBusinessApplication } from "../../../helpers/businessApplication";
import type { OutputType } from "./status_GET.schema";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId } = await getServerUserSession(request);
    if (user.role !== "teacher" && user.role !== "admin") {
      return new Response(superjson.stringify({ error: "Unauthorized" }), { status: 403 });
    }
    const application = await getLatestBusinessApplication(effectiveTeacherId);
    return new Response(superjson.stringify({ application } satisfies OutputType));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: error.message }), { status: 401 });
    }
    console.error("Error loading Business application:", error);
    return new Response(superjson.stringify({ error: "Could not load your Business application." }), { status: 500 });
  }
}