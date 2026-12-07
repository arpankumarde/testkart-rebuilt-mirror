import superjson from "superjson";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { loadAdminTeacherPlanLimits } from "../../../helpers/adminTeacherPlanLimits";
import { schema, OutputType } from "./plan-limits_GET.schema";

const json = (body: unknown, status = 200) =>
  new Response(superjson.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);

    const url = new URL(request.url);
    const { teacherId } = schema.parse({ teacherId: url.searchParams.get("teacherId") });

    const result = await loadAdminTeacherPlanLimits(teacherId);
    if (!result) return json({ error: "Teacher not found." }, 404);
    return json(result satisfies OutputType);
  } catch (error) {
    console.error("Error loading teacher plan limits:", error);
    if (error instanceof Error && error.name === "NotAuthenticatedError") {
      return json({ error: "Not authenticated" }, 401);
    }
    if (error instanceof Error && error.name === "ForbiddenError") {
      return json({ error: error.message }, 403);
    }
    if (error instanceof Error && error.name === "ZodError") {
      return json({ error: "Invalid request" }, 400);
    }
    return json({ error: "Could not load this teacher's limits. Please try again." }, 500);
  }
}