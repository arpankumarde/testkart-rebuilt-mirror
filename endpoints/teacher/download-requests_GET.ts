import superjson from "superjson";
import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import type { DownloadRequestStatus } from "../../helpers/downloadRequests";
import type { OutputType } from "./download-requests_GET.schema";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId } = await getServerUserSession(request);
    if (user.role !== "teacher" && user.role !== "admin") {
      return new Response(superjson.stringify({ error: "Unauthorized" }), { status: 403 });
    }

    const rows = await db
      .selectFrom("digitalProductDownloadRequests as r")
      .innerJoin("digitalProducts as p", "p.id", "r.productId")
      .innerJoin("students as s", "s.id", "r.studentId")
      .select([
        "r.id",
        "r.status",
        "r.message",
        "r.createdAt",
        "r.productId",
        "p.title as productTitle",
        "s.displayName as studentName",
      ])
      .where("p.teacherId", "=", effectiveTeacherId)
      .where("r.status", "=", "pending")
      .orderBy("r.createdAt", "desc")
      .limit(100)
      .execute();

    const output: OutputType = {
      requests: rows.map((row) => ({
        ...row,
        status: row.status as DownloadRequestStatus,
        studentName: row.studentName || "Student",
      })),
    };
    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("Error listing download requests:", error);
    const message = error instanceof Error ? error.message : "Could not load download requests";
    return new Response(superjson.stringify({ error: message }), { status: 500 });
  }
}