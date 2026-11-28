import superjson from "superjson";
import { ZodError } from "zod";
import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";
import { schema, OutputType } from "./occupation_POST.schema";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId, teacherRole } = await getServerUserSession(request);

    if (user.role !== "teacher") {
      return new Response(superjson.stringify({ error: "Unauthorized: teacher role required" }), { status: 403 });
    }
    if (teacherRole === "manager") {
      return new Response(superjson.stringify({ error: "Only the account owner can set this." }), { status: 403 });
    }

    const { currentOccupation } = schema.parse(superjson.parse(await request.text()));

    const row = await db
      .updateTable("teachers")
      .set({ currentOccupation, updatedAt: new Date() })
      .where("id", "=", effectiveTeacherId)
      .returning("currentOccupation")
      .executeTakeFirst();

    if (!row?.currentOccupation) {
      return new Response(superjson.stringify({ error: "Teacher not found" }), { status: 404 });
    }

    const output: OutputType = { currentOccupation: row.currentOccupation };
    return new Response(superjson.stringify(output));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: "Not authenticated" }), { status: 401 });
    }
    if (error instanceof ZodError) {
      return new Response(superjson.stringify({ error: error.errors[0]?.message ?? "Validation error" }), {
        status: 400,
      });
    }
    console.error("Error saving teacher occupation:", error);
    return new Response(superjson.stringify({ error: "Your answer was not saved. Try again." }), { status: 500 });
  }
}
