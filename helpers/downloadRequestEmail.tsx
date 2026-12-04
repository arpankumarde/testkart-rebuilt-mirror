import { sendEmail } from "./sendEmail";
import { escapeEmailHtml, getBrandedEmailHtml } from "./emailBaseTemplate";
import { SITE_ORIGIN } from "./shareLinks";

/** Tells the teacher a buyer wants to download a note. Never throws. */
export async function sendDownloadRequestEmail(args: {
  to: string;
  teacherName: string;
  studentName: string;
  noteTitle: string;
  message: string | null;
}): Promise<void> {
  const subject = `Download request: ${args.noteTitle}`;
  const greeting = `Hi ${args.teacherName || "there"},`;
  const body = `${args.studentName} bought "${args.noteTitle}" and is asking to download it. Downloads are off for this note. If you allow it, downloads turn on for everyone who bought this note.`;
  const url = `${SITE_ORIGIN}/teacher/products`;
  const messageHtml = args.message
    ? `<p style="margin:16px 0 0"><strong>Message from the student</strong><br>${escapeEmailHtml(args.message).replace(/\r?\n/g, "<br>")}</p>`
    : "";
  try {
    const html = getBrandedEmailHtml({
      title: subject,
      preheaderText: `${args.studentName} is asking to download your note`,
      heading: "A student is asking to download your note",
      bodyHtml: `<p style="margin:0">${escapeEmailHtml(greeting)}</p><p style="margin:12px 0 0">${escapeEmailHtml(body)}</p>${messageHtml}`,
      ctaLabel: "Allow or decline",
      ctaUrl: url,
    });
    const text = `${greeting}\n\n${body}${args.message ? `\n\nMessage from the student: ${args.message}` : ""}\n\nAllow or decline: ${url}`;
    await sendEmail({ to: args.to, subject, html, text });
  } catch (err) {
    console.error("Failed to send download request email:", err);
  }
}