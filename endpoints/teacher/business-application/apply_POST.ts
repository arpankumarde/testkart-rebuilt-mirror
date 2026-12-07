import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";
import { jsonbParam } from "../../../helpers/jsonbParam";
import { buildBusinessSnapshot, OPEN_BUSINESS_STATUSES } from "../../../helpers/businessApplication";
import { sendAdminNotification } from "../../../helpers/sendAdminNotification";
import { schema, type OutputType } from "./apply_POST.schema";

/** A teacher asks for the Business plan; the admin queue gets their account details with it. */
export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId, teacherRole } = await getServerUserSession(request);
    if (teacherRole === "manager") {
      return new Response(superjson.stringify({ error: "Only account owners can access this feature" }), { status: 403 });
    }
    if (user.role !== "teacher") {
      return new Response(superjson.stringify({ error: "Only teachers can apply for the Business plan." }), { status: 403 });
    }

    const { note } = schema.parse(superjson.parse(await request.text()));

    const open = await db
      .selectFrom("businessApplications")
      .select("id")
      .where("teacherId", "=", effectiveTeacherId)
      .where("status", "in", OPEN_BUSINESS_STATUSES)
      .executeTakeFirst();
    if (open) {
      return new Response(superjson.stringify({ error: "You already have a Business application under review." }), { status: 409 });
    }

    const snapshot = await buildBusinessSnapshot(effectiveTeacherId);
    const inserted = await db
      .insertInto("businessApplications")
      .values({ teacherId: effectiveTeacherId, note: note || null, snapshot: jsonbParam(snapshot) })
      .returning("id")
      .executeTakeFirstOrThrow();

    void sendAdminNotification("business_application", {
      userName: snapshot.teacher.displayName ?? `Teacher ${effectiveTeacherId}`,
      userEmail: snapshot.teacher.email,
      userId: effectiveTeacherId,
    });

    return new Response(superjson.stringify({ id: inserted.id, status: "pending" } satisfies OutputType));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: error.message }), { status: 401 });
    }
    const message = error instanceof Error ? error.message : "";
    if (message.includes("business_applications_one_open")) {
      return new Response(superjson.stringify({ error: "You already have a Business application under review." }), { status: 409 });
    }
    console.error("Error submitting Business application:", error);
    return new Response(superjson.stringify({ error: "Could not send your application. Please try again." }), { status: 500 });
  }
}