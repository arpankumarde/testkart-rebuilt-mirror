import superjson from "superjson";
import { ZodError } from "zod";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { jsonbParam } from "../../../helpers/jsonbParam";
import { hasLimitOverrides } from "../../../helpers/planLimits";
import { loadAdminTeacherPlanLimits } from "../../../helpers/adminTeacherPlanLimits";
import { schema, OutputType } from "./plan-limits_POST.schema";

const json = (body: unknown, status = 200) =>
  new Response(superjson.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/*
 * Saves one teacher's limit overrides, which replace their plan's limits
 * (higher or lower) until cleared. Sending no overrides removes the row, so
 * the teacher goes back to their plan's limits.
 */
export async function handle(request: Request): Promise<Response> {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    const { teacherId, overrides, note } = schema.parse(superjson.parse(await request.text()));

    const teacher = await db.selectFrom("teachers").select("id").where("id", "=", teacherId).executeTakeFirst();
    if (!teacher) return json({ error: "Teacher not found." }, 404);

    if (hasLimitOverrides(overrides)) {
      const values = { overrides: jsonbParam(overrides), note: note || null, updatedBy: admin.id, updatedAt: new Date() };
      await db
        .insertInto("teacherLimitOverrides")
        .values({ teacherId, ...values })
        .onConflict((oc) => oc.column("teacherId").doUpdateSet(values))
        .execute();
      console.log(`Admin ${admin.id} set limit overrides for teacher ${teacherId}: ${JSON.stringify(overrides)}`);
    } else {
      await db.deleteFrom("teacherLimitOverrides").where("teacherId", "=", teacherId).execute();
      console.log(`Admin ${admin.id} cleared limit overrides for teacher ${teacherId}`);
    }

    const result = await loadAdminTeacherPlanLimits(teacherId);
    if (!result) return json({ error: "Teacher not found." }, 404);
    return json(result satisfies OutputType);
  } catch (error) {
    console.error("Error saving teacher plan limits:", error);
    if (error instanceof Error && error.name === "NotAuthenticatedError") {
      return json({ error: "Not authenticated" }, 401);
    }
    if (error instanceof Error && error.name === "ForbiddenError") {
      return json({ error: error.message }, 403);
    }
    if (error instanceof ZodError) {
      return json({ error: error.issues[0]?.message ?? "Invalid request" }, 400);
    }
    return json({ error: "Could not save these limits. Please try again." }, 500);
  }
}