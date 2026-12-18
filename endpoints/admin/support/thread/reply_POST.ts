import { schema, OutputType } from "./reply_POST.schema";
import superjson from 'superjson';
 import { db } from "../../../../helpers/db";
 import { getAdminServerSessionOrThrow } from "../../../../helpers/getAdminSession";
 import { sendTemplateEmail } from "../../../../helpers/sendTemplateEmail";
import { sendEmail } from "../../../../helpers/sendEmail";
import { escapeEmailHtml, getBrandedEmailHtml } from "../../../../helpers/emailBaseTemplate";
import { supportMessageEmailHtml } from "../../../../helpers/supportAttachmentRules";
import { insertSupportAttachments, verifySupportAttachments } from "../../../../helpers/supportAttachmentStorage";

const TEACHER_SUPPORT_TICKETS_EMAIL = "teacher-support-tickets@testkart.in";
 
 export async function handle(request: Request) {
   try {
     const admin = await getAdminServerSessionOrThrow(request);

    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    const thread = await db.selectFrom("supportThreads")
      .where("id", "=", input.threadId)
      .selectAll()
      .executeTakeFirst();

    if (!thread) {
      return new Response(superjson.stringify({ error: "Thread not found" }), { status: 404 });
    }

    const attachments = await verifySupportAttachments(input.attachments);

    const message = await db.transaction().execute(async (trx) => {
      if (input.lastMessageId !== undefined) {
        await trx.selectFrom("supportThreads")
          .where("id", "=", thread.id)
          .select("id")
          .forUpdate()
          .executeTakeFirst();
        const latest = await trx.selectFrom("supportMessages")
          .where("threadId", "=", thread.id)
          .select("id")
          .orderBy("id", "desc")
          .limit(1)
          .executeTakeFirst();
        if (latest?.id !== input.lastMessageId) {
          throw new Error("This thread has a newer message. Read it again before replying.");
        }
        await trx.updateTable("supportMessages")
          .set({ isRead: true })
          .where("threadId", "=", thread.id)
          .where("senderType", "=", "teacher")
          .where("isRead", "=", false)
          .where("id", "<=", input.lastMessageId)
          .execute();
      }

      const newMessage = await trx.insertInto("supportMessages")
        .values({
          threadId: thread.id,
          senderType: "admin",
          senderId: admin.id,
          messageText: input.message,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      await insertSupportAttachments(trx, newMessage.id, attachments);

      await trx.updateTable("supportThreads")
        .set({
          lastMessageAt: new Date(),
          updatedAt: new Date(),
        })
        .where("id", "=", thread.id)
        .execute();

       return newMessage;
     });
 
        // Send notification to teacher
    if (thread.teacherId) {
      const teacher = await db.selectFrom("teachers")
        .select(["email", "displayName"])
        .where("id", "=", thread.teacherId)
        .executeTakeFirst();

      if (teacher?.email) {
        await sendTemplateEmail("support_reply_to_teacher", teacher.email, {
          teacherName: teacher.displayName,
          subject: thread.subject,
        }).catch((err) => console.error("Failed to send support reply email:", err));
      }
    }

    const replyTimestamp = new Date().toISOString();

    const htmlContent = getBrandedEmailHtml({
      title: "Admin replied to a support ticket",
      audience: "admin",
      campaign: "admin_support_admin_reply",
      eyebrow: "Support",
      tone: "blue",
      heading: "Admin replied to a ticket",
      subheading: `Ticket #${thread.id} · ${escapeEmailHtml(thread.subject)}`,
      table: [
        { label: "Replied by", value: "Admin" },
        { label: "Replied", value: replyTimestamp },
      ],
      bodyHtml: `
        <p style="margin:0 0 8px;font-weight:600;">Reply</p>
        ${supportMessageEmailHtml(input.message, attachments)}
      `,
      ctaLabel: "Open in admin",
      ctaUrl: "https://testkart.in/admin/support",
    });

    await sendEmail({
      to: TEACHER_SUPPORT_TICKETS_EMAIL,
      subject: `[Admin Reply #${thread.id}] ${thread.subject}`,
      html: htmlContent,
    }).catch(err => console.error("Failed to send admin support reply notification email:", err));

     return new Response(superjson.stringify({ ...message, attachments } satisfies OutputType));
   } catch (error) {
     return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "Unknown error" }), { status: 400 });
  }
}