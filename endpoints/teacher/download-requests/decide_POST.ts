import superjson from "superjson";
import { db } from "../../../helpers/db";
import { emailDownloadDecision, settleDownloadRequests } from "../../../helpers/downloadDecision";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { schema, OutputType } from "./decide_POST.schema";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId } = await getServerUserSession(request);
    if (user.role !== "teacher" && user.role !== "admin") {
      return new Response(superjson.stringify({ error: "Unauthorized" }), { status: 403 });
    }
    const input = schema.parse(superjson.parse(await request.text()));

    // One decision covers the whole note, so every waiting request for it is settled together.
    const studentIds = await db.transaction().execute(async (trx) => {
      const note = await trx
        .selectFrom("digitalProducts")
        .select("id")
        .where("id", "=", input.productId)
        .where("teacherId", "=", effectiveTeacherId)
        .executeTakeFirst();
      if (!note) return null;
      if (input.decision === "approved") {
        await trx.updateTable("digitalProducts").set({ allowDownload: true }).where("id", "=", note.id).execute();
      }
      return settleDownloadRequests(trx, note.id, input.decision);
    });

    if (!studentIds) {
      return new Response(superjson.stringify({ error: "Note not found" }), { status: 404 });
    }
    console.log(`Download requests for note ${input.productId} ${input.decision} by ${user.role} ${user.id}`);
    await emailDownloadDecision(input.productId, input.decision, studentIds);
    return new Response(superjson.stringify({ success: true } satisfies OutputType));
  } catch (error) {
    console.error("Error deciding download requests:", error);
    const message = error instanceof Error ? error.message : "Could not save your decision";
    return new Response(superjson.stringify({ error: message }), { status: 500 });
  }
}