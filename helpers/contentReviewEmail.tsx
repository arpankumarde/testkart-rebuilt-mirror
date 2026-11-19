import { db } from "./db";
import { sendEmail } from "./sendEmail";
import { renderConsoleTemplateEmail } from "./consoleTemplateEmails";
import { SITE_ORIGIN } from "./shareLinks";

/*
 * Approved/rejected emails for teacher content, shared by the review queue and the admin preview status actions.
 * The copy lives in helpers/consoleTemplateEmails, which renders it in the teacher layout with a tagged CTA.
 * Callers must await it: Floot refuses a send started after the handler has returned.
 */

/** The teacher editor a rejected item's CTA opens; the list page when the type has no editor. */
export function teacherEditUrl(contentType: string, contentId: number): string {
  switch (contentType) {
    case "mock_test":
      return `${SITE_ORIGIN}/teacher/create-test/${contentId}/test-items`;
    case "course":
      return `${SITE_ORIGIN}/teacher/courses/${contentId}/edit`;
    case "digital_product":
      return `${SITE_ORIGIN}/teacher/products/${contentId}/edit`;
    case "course_bundle":
      return `${SITE_ORIGIN}/teacher/bundles/${contentId}/edit`;
    case "live_test":
      return `${SITE_ORIGIN}/teacher/live-test/${contentId}/edit`;
    default:
      return `${SITE_ORIGIN}/teacher/dashboard`;
  }
}

/** Never throws; a missing template or send failure is logged and skipped. */
export async function sendReviewEmail(
  teacherEmail: string,
  teacherName: string,
  contentType: string,
  contentId: number,
  contentTitle: string,
  action: "approve" | "reject",
  adminNotes?: string | null,
  /** A live unlisted item's request to go public; rejecting it leaves the item live and unlisted. */
  publicRequest = false
) {
  const standardKey = action === "approve" ? "content_review_approved" : "content_review_rejected";
  const requestKey = action === "approve" ? "content_public_request_approved" : "content_public_request_rejected";
  const templateKey = publicRequest ? requestKey : standardKey;

  try {
    /* Notes can hold several reasons, one per paragraph; the template escapes them and keeps the line breaks. */
    const rendered = renderConsoleTemplateEmail(templateKey, {
      displayName: teacherName,
      contentType: contentType.replace(/_/g, " "),
      contentTitle,
      adminNotes: adminNotes ?? "",
      fixUrl: teacherEditUrl(contentType, contentId),
    });

    if (!rendered) {
      console.warn(`Email template '${templateKey}' has no code version, skipping email.`);
      return;
    }

    await sendEmail({ to: teacherEmail, ...rendered });
  } catch (err) {
    console.error(`Failed to send review email (${templateKey}):`, err);
  }
}

export async function getContentTitle(contentType: string, contentId: number): Promise<string> {
  try {
    switch (contentType) {
      case "mock_test": {
        const row = await db.selectFrom("mockTests").select("title").where("id", "=", contentId).executeTakeFirst();
        return row?.title ?? "Unknown";
      }
      case "course": {
        const row = await db.selectFrom("courses").select("title").where("id", "=", contentId).executeTakeFirst();
        return row?.title ?? "Unknown";
      }
      case "digital_product": {
        const row = await db.selectFrom("digitalProducts").select("title").where("id", "=", contentId).executeTakeFirst();
        return row?.title ?? "Unknown";
      }
      case "course_bundle": {
        const row = await db.selectFrom("courseBundles").select("title").where("id", "=", contentId).executeTakeFirst();
        return row?.title ?? "Unknown";
      }
      case "live_test": {
        const row = await db.selectFrom("liveTests").select("title").where("id", "=", contentId).executeTakeFirst();
        return row?.title ?? "Unknown";
      }
      default:
        return "Unknown";
    }
  } catch {
    return "Unknown";
  }
}
