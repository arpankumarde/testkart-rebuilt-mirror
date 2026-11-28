import superjson from "superjson";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { getTeacherFollowerCounts } from "../../../helpers/teacherFollowerCount";
import { schema, OutputType } from "./follower-count_GET.schema";

const json = (body: unknown, status = 200) =>
  new Response(superjson.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);

    const url = new URL(request.url);
    const { teacherId } = schema.parse({ teacherId: url.searchParams.get("teacherId") });

    const counts = await getTeacherFollowerCounts(teacherId);
    if (!counts) return json({ error: "Teacher not found." }, 404);

    return json({ teacherId, ...counts } satisfies OutputType);
  } catch (error) {
    console.error("Error loading teacher follower count:", error);
    if (error instanceof Error && error.name === "NotAuthenticatedError") {
      return json({ error: "Not authenticated" }, 401);
    }
    if (error instanceof Error && error.name === "ForbiddenError") {
      return json({ error: error.message }, 403);
    }
    if (error instanceof Error && error.name === "ZodError") {
      return json({ error: "Invalid request" }, 400);
    }
    return json({ error: error instanceof Error ? error.message : "An unknown error occurred" }, 500);
  }
}