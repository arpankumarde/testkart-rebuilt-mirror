import { schema, OutputType } from "./send-test_POST.schema";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { sendEmail } from "../../../helpers/sendEmail";
import {
  extractPlaceholders,
  fillWithSamples,
  getSampleValue,
} from "../../../helpers/emailPreviewSamples";
import { renderConsoleTemplateEmail } from "../../../helpers/consoleTemplateEmails";
import superjson from "superjson";

export async function handle(request: Request) {
  try {
    // Require admin authentication
    await getAdminServerSessionOrThrow(request);

    const json = superjson.parse(await request.text());
    const { templateId, recipientEmail } = schema.parse(json);

    // Fetch the template
    const template = await db
      .selectFrom("emailTemplates")
      .select(["templateKey", "subject", "htmlContent", "textContent", "placeholders"])
      .where("id", "=", templateId)
      .executeTakeFirst();

    if (!template) {
      return new Response(
        superjson.stringify({
          error: "Template not found",
        }),
        { status: 404 }
      );
    }

    // Fill placeholders with the same sample values the admin preview uses, so
    // a test email and the preview pane render identically. A key that renders
    // from helpers/consoleTemplateEmails no longer sends the stored HTML, so the
    // test sends the code version - what a real recipient gets.
    const names = extractPlaceholders(
      template.subject,
      template.htmlContent,
      template.textContent
    );
    const rendered = renderConsoleTemplateEmail(
      template.templateKey,
      Object.fromEntries(names.map((name) => [name, getSampleValue(name)]))
    );

    const subject = rendered?.subject ?? fillWithSamples(template.subject);
    const htmlContent = rendered?.html ?? fillWithSamples(template.htmlContent);
    const textContent = rendered?.text ?? fillWithSamples(template.textContent);

    // Send the email
    const emailResult = await sendEmail({
      to: recipientEmail,
      subject: `[TEST] ${subject}`,
      html: htmlContent,
      text: textContent || undefined,
    });

    if (!emailResult.success) {
      console.error("Failed to send test email:", emailResult.error);
      return new Response(
        superjson.stringify({
          error: "Failed to send email via provider",
        }),
        { status: 500 }
      );
    }

    return new Response(
      superjson.stringify({
        success: true,
        message: `Test email sent to ${recipientEmail}`,
      } satisfies OutputType)
    );
  } catch (error) {
    console.error("Error sending test email:", error);
    return new Response(
      superjson.stringify({
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      { status: 500 }
    );
  }
}