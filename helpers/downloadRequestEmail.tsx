import { studentGreeting } from "./downloadDecision";
import { escapeEmailHtml, getBrandedEmailHtml } from "./emailBaseTemplate";
import { sendEmail, type SendEmailParams } from "./sendEmail";
import { SITE_ORIGIN } from "./shareLinks";

/** To the teacher, for the first student waiting on a note. Later students join the same request without an email. */
export function buildTeacherRequestEmail(args: {
  to: string;
  teacherName: string;
  studentName: string;
  noteTitle: string;
  message: string | null;
}): SendEmailParams {
  const subject = `Download request: ${args.noteTitle}`;
  const greeting = `Hi ${args.teacherName || "there"},`;
  const body = `${args.studentName} bought "${args.noteTitle}" and is asking to download it. Downloads are off for this note. If you allow it, downloads turn on for everyone who bought this note.`;
  const once = "If more students ask before you answer, they are added to this request and one answer covers them all.";
  const url = `${SITE_ORIGIN}/teacher/products`;
  const messageHtml = args.message
    ? `<p style="margin:16px 0 0"><strong>Message from the student</strong><br>${escapeEmailHtml(args.message).replace(/\r?\n/g, "<br>")}</p>`
    : "";
  const html = getBrandedEmailHtml({
    title: subject,
    preheaderText: `${args.studentName} is asking to download your note`,
    heading: "A student is asking to download your note",
    bodyHtml: `<p style="margin:0">${escapeEmailHtml(greeting)}</p><p style="margin:12px 0 0">${escapeEmailHtml(body)}</p>${messageHtml}<p style="margin:16px 0 0">${once}</p>`,
    ctaLabel: "Allow or decline",
    ctaUrl: url,
  });
  const text = `${greeting}\n\n${body}${args.message ? `\n\nMessage from the student: ${args.message}` : ""}\n\n${once}\n\nAllow or decline: ${url}`;
  return { to: args.to, subject, html, text };
}

/** To the student, confirming the request. helpers/downloadDecision sends the answer. */
export function buildStudentRequestEmail(args: {
  to: string;
  studentName: string | null;
  teacherName: string;
  productId: number;
  noteTitle: string;
}): SendEmailParams {
  const teacher = args.teacherName.trim() || "your teacher";
  const subject = `Download request sent: ${args.noteTitle}`;
  const greeting = studentGreeting(args.studentName);
  const body = `Your request to download "${args.noteTitle}" is with ${teacher}. We will email you again when they allow or decline it. Until then, you can read the note on Testkart.`;
  const url = `${SITE_ORIGIN}/student/shop/${args.productId}`;
  const ctaLabel = "Read the note";
  const html = getBrandedEmailHtml({
    title: subject,
    preheaderText: "We will email you again when your teacher answers.",
    audience: "student",
    campaign: "student_download_request_sent",
    eyebrow: "Download request",
    accent: "info",
    heading: "Your download request was sent",
    bodyHtml: `<p style="margin:0">${escapeEmailHtml(greeting)}</p><p style="margin:12px 0 0">${escapeEmailHtml(body)}</p>`,
    ctaLabel,
    ctaUrl: url,
  });
  return { to: args.to, subject, html, text: `${greeting}\n\n${body}\n\n${ctaLabel}: ${url}` };
}

/** Never throws: the request is already saved. Await it, Floot drops sends still running when the handler returns. */
export async function sendDownloadRequestEmails(emails: SendEmailParams[]): Promise<void> {
  await Promise.all(
    emails.map(async (email) => {
      const result = await sendEmail(email);
      if (!result.success) console.error(`Download request email "${email.subject}" was not sent`);
    })
  );
}