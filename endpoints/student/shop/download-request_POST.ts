import superjson from "superjson";
import { ZodError } from "zod";
import { db } from "../../../helpers/db";
import { activeAccessSql } from "../../../helpers/accessPlansServer";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { saveDownloadRequest } from "../../../helpers/downloadRequests";
import { usableEmail } from "../../../helpers/downloadDecision";
import {
  buildStudentRequestEmail,
  buildTeacherRequestEmail,
  sendDownloadRequestEmails,
} from "../../../helpers/downloadRequestEmail";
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
      .innerJoin("students", "students.id", "digitalProductPurchases.studentId")
      .select([
        "digitalProducts.title",
        "teachers.email as teacherEmail",
        "teachers.displayName as teacherName",
        "students.email as studentEmail",
        "students.emailBouncedAt as studentEmailBouncedAt",
        "students.displayName as studentName",
      ])
      .where("digitalProductPurchases.productId", "=", input.productId)
      .where("digitalProductPurchases.studentId", "=", user.id)
      .where(activeAccessSql("digitalProductPurchases.accessExpiresAt"))
      .executeTakeFirst();

    if (!purchase) return reply({ error: "Only students who bought this note can ask to download it." }, 403);

    const outcome = await db
      .transaction()
      .execute((trx) =>
        saveDownloadRequest(trx, { studentId: user.id, productId: input.productId, message: input.message || null })
      );

    if (outcome === "already-on") return reply({ error: "Downloads are already on for this note." }, 400);
    if (outcome === "already-asked") return reply({ status: "pending" } satisfies OutputType);

    const emails = [];
    if (outcome === "first" && purchase.teacherEmail) {
      emails.push(
        buildTeacherRequestEmail({
          to: purchase.teacherEmail,
          teacherName: purchase.teacherName ?? "",
          studentName: purchase.studentName || "A student",
          noteTitle: purchase.title,
          message: input.message || null,
        })
      );
    }
    const studentEmail = purchase.studentEmailBouncedAt ? null : usableEmail(purchase.studentEmail);
    if (studentEmail) {
      emails.push(
        buildStudentRequestEmail({
          to: studentEmail,
          studentName: purchase.studentName,
          teacherName: purchase.teacherName ?? "",
          productId: input.productId,
          noteTitle: purchase.title,
        })
      );
    }
    await sendDownloadRequestEmails(emails);

    return reply({ status: "pending" } satisfies OutputType);
  } catch (error) {
    if (error instanceof ZodError) return reply({ error: error.errors[0]?.message ?? "Invalid request" }, 400);
    console.error("Error saving download request:", error);
    return reply({ error: error instanceof Error ? error.message : "Could not send the request" }, 500);
  }
}