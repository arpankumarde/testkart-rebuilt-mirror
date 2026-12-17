import { db } from "./db";
import { sendEmail } from "./sendEmail";
import { escapeEmailHtml, withStudentAppPromo } from "./emailBaseTemplate";
import { studentEmailCampaign, tagEmailLinks } from "./emailTracking";
import { renderStudentTemplateEmail } from "./studentTemplateEmails";
import { renderConsoleTemplateEmail } from "./consoleTemplateEmails";
import { storeSender, type StoreEmailBrand } from "./storeEmailBrand";

export const ADMIN_EMAIL = "teamtestkart@gmail.com";

// Templates that only ever go to students. They are built in code
// (helpers/studentTemplateEmails) and have no row in the email_templates table.
const STUDENT_TEMPLATE_KEYS = new Set([
  "welcome_student",
  "welcome_store_student",
  "live_test_reminder",
  "live_test_results",
  "review_reminder",
  "student_bank_details_verified",
  "student_bank_details_rejected",
  "student_withdrawal_requested",
  "wallet_credit_received",
]);

/**
 * Sends a templated email. The copy comes from code: the student version in
 * helpers/studentTemplateEmails, the teacher/admin version in
 * helpers/consoleTemplateEmails. Only a key with no code version on the side it
 * is going to falls back to the `emailTemplates` table, where admins can edit
 * it - the masterclass mails are the ones left.
 *
 * @param templateKey - The unique key of the template
 * @param to - The recipient email address(es)
 * @param placeholders - Values for the {{placeholders}} in the template
 * @param options.studentAppPromo - Marks the recipient as a student. Defaults to true for
 *   student-only templates; pass it for templates shared by students and teachers, so a
 *   student gets the student version when one exists.
 * @param options.store - The TeachApp store a student email comes from. Only code templates carry it.
 * @returns A promise that resolves to an object indicating success or failure
 */
export async function sendTemplateEmail(
  templateKey: string,
  to: string | string[],
  placeholders: Record<string, string>,
  options: { studentAppPromo?: boolean; store?: StoreEmailBrand | null } = {}
): Promise<{ success: boolean; skipped?: boolean }> {
  try {
    const forStudent = options.studentAppPromo ?? STUDENT_TEMPLATE_KEYS.has(templateKey);

    const rendered = forStudent
      ? renderStudentTemplateEmail(templateKey, placeholders, options.store)
      : renderConsoleTemplateEmail(templateKey, placeholders);

    if (rendered) {
      const result = await sendEmail({ to, ...rendered, ...storeSender(forStudent ? options.store : null) });
      return { success: result.success };
    }

    const template = await db
      .selectFrom("emailTemplates")
      .selectAll()
      .where("templateKey", "=", templateKey)
      .where("isActive", "=", true)
      .executeTakeFirst();

    if (!template) {
      console.warn(`Email template '${templateKey}' not found or is inactive. Skipping email.`);
      return { success: false, skipped: true };
    }

    let subject = template.subject;
    let htmlContent = template.htmlContent;
    let textContent = template.textContent || undefined;

    // Replace all placeholders in the subject and body. Values are plain text
    // (a registrant's name, a masterclass title, a URL), so the HTML body gets
    // them escaped; the subject and the text part get them as they are.
    for (const [key, value] of Object.entries(placeholders)) {
      const token = `{{${key}}}`;
      subject = subject.split(token).join(value);
      htmlContent = htmlContent.split(token).join(escapeEmailHtml(value));
      if (textContent) {
        textContent = textContent.split(token).join(value);
      }
    }

    if (forStudent) {
      htmlContent = tagEmailLinks(withStudentAppPromo(htmlContent), studentEmailCampaign(templateKey));
    }

    const result = await sendEmail({
      to,
      subject,
      html: htmlContent,
      text: textContent,
    });

    return { success: result.success };
  } catch (error) {
    console.error(`Failed to send template email '${templateKey}':`, error);
    return { success: false };
  }
}
