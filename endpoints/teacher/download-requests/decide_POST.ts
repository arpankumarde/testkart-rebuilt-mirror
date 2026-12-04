import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { schema, OutputType } from "./decide_POST.schema";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId } = await getServerUserSession(request);
    if (user.role !== "teacher" && user.role !== "admin") {
      return new Response(superjson.stringify({ error: "Unauthorized" }), { status: 403 });
    }
    const input = schema.parse(superjson.parse(await request.text()));

    // Allowing turns downloads on for the whole note, so every other waiting request for it is settled too.
    const found = await db.transaction().execute(async (trx) => {
      const target = await trx
        .selectFrom("digitalProductDownloadRequests as r")
        .innerJoin("digitalProducts as p", "p.id", "r.productId")
        .select(["r.productId"])
        .where("r.id", "=", input.requestId)
        .where("p.teacherId", "=", effectiveTeacherId)
        .executeTakeFirst();
      if (!target) return false;
      const now = new Date();
      if (input.decision === "approved") {
        await trx.updateTable("digitalProducts").set({ allowDownload: true }).where("id", "=", target.productId).execute();
        await trx
          .updateTable("digitalProductDownloadRequests")
          .set({ status: "approved", decidedAt: now })
          .where("productId", "=", target.productId)
          .where("status", "=", "pending")
          .execute();
      } else {
        await trx
          .updateTable("digitalProductDownloadRequests")
          .set({ status: "declined", decidedAt: now })
          .where("id", "=", input.requestId)
          .execute();
      }
      return true;
    });

    if (!found) {
      return new Response(superjson.stringify({ error: "Request not found" }), { status: 404 });
    }
    console.log(`Download request ${input.requestId} ${input.decision} by ${user.role} ${user.id}`);
    return new Response(superjson.stringify({ success: true } satisfies OutputType));
  } catch (error) {
    console.error("Error deciding download request:", error);
    const message = error instanceof Error ? error.message : "Could not save your decision";
    return new Response(superjson.stringify({ error: message }), { status: 500 });
  }
}