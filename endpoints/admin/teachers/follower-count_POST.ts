import superjson from "superjson";
import { ZodError } from "zod";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { getTeacherFollowerCounts } from "../../../helpers/teacherFollowerCount";
import { schema, OutputType } from "./follower-count_POST.schema";

const json = (body: unknown, status = 200) =>
  new Response(superjson.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/* Sets or clears the teacher's public follower count. Only teachers.followers_count_override changes. */
export async function handle(request: Request): Promise<Response> {
  try {
    const admin = await getAdminServerSessionOrThrow(request);

    const { teacherId, override } = schema.parse(superjson.parse(await request.text()));

    const updated = await db
      .updateTable("teachers")
      .set({ followersCountOverride: override })
      .where("id", "=", teacherId)
      .returning("id")
      .executeTakeFirst();
    if (!updated) return json({ error: "Teacher not found." }, 404);

    console.log(
      `Admin ${admin.id} ${override === null ? "cleared the follower count override" : `set the follower count override to ${override}`} for teacher ${teacherId}`
    );

    const counts = await getTeacherFollowerCounts(teacherId);
    if (!counts) return json({ error: "Teacher not found." }, 404);

    return json({ teacherId, ...counts } satisfies OutputType);
  } catch (error) {
    console.error("Error saving teacher follower count override:", error);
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