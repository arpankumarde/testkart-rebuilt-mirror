import superjson from "superjson";
import { ZodError } from "zod";
import { db } from "../../../helpers/db";
import { activeAccessSql } from "../../../helpers/accessPlansServer";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { loadDownloadRequestStatuses } from "../../../helpers/downloadRequests";
import { sendDownloadRequestEmail } from "../../../helpers/downloadRequestEmail";
import { schema, OutputType } from "./download-request_POST.schema";

const reply = (body: unknown, status = 200) => new Response(superjson.stringify(body), { status });

export async function handle(request: Request): Promise<Response> {
  try {
    const { user } = await getServerUserSession(request);
    const input = schema.parse(superjson.parse(await request.text()));

    const purchase = await db
      .selectFrom("digitalProductPurchases")
      .innerJoin("digitalProducts", "digitalProducts.id", "digitalProductPurchases.productId")
      .innerJoin("teachers", "teachers.id", "digitalProducts.teacherId")
      .select([
        "digitalProducts.allowDownload",
        "digitalProducts.title",
        "teachers.email as teacherEmail",
        "teachers.displayName as teacherName",
      ])
      .where("digitalProductPurchases.productId", "=", input.productId)
      .where("digitalProductPurchases.studentId", "=", user.id)
      .where(activeAccessSql("digitalProductPurchases.accessExpiresAt"))
      .executeTakeFirst();

    if (!purchase) return reply({ error: "Only students who bought this note can ask to download it." }, 403);
    if (purchase.allowDownload) return reply({ error: "Downloads are already on for this note." }, 400);

    const existing = (await loadDownloadRequestStatuses(db, user.id, [input.productId])).get(input.productId);
    if (existing === "pending") {
      return reply({ status: "pending" } satisfies OutputType);
    }

    await db
      .insertInto("digitalProductDownloadRequests")
      .values({ studentId: user.id, productId: input.productId, message: input.message || null })
      .onConflict((oc) =>
        oc
          .columns(["studentId", "productId"])
          .doUpdateSet({ status: "pending", message: input.message || null, createdAt: new Date(), decidedAt: null })
      )
      .execute();

    if (purchase.teacherEmail) {
      await sendDownloadRequestEmail({
        to: purchase.teacherEmail,
        teacherName: purchase.teacherName ?? "",
        studentName: user.displayName || "A student",
        noteTitle: purchase.title,
        message: input.message || null,
      });
    }

    return reply({ status: "pending" } satisfies OutputType);
  } catch (error) {
    if (error instanceof ZodError) return reply({ error: error.errors[0]?.message ?? "Invalid request" }, 400);
    console.error("Error saving download request:", error);
    return reply({ error: error instanceof Error ? error.message : "Could not send the request" }, 500);
  }
}