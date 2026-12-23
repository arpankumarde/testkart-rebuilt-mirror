import type { Kysely, Transaction } from "kysely";
import { activeAccessSql } from "./accessPlansServer";
import { db } from "./db";
import { escapeEmailHtml, getBrandedEmailHtml } from "./emailBaseTemplate";
import { isPlaceholderDisplayName } from "./isPlaceholderDisplayName";
import type { DB } from "./schema";
import { sendEmail, type SendEmailParams } from "./sendEmail";
import { SITE_ORIGIN } from "./shareLinks";

export type DownloadDecision = "approved" | "declined";

/** Resend takes 50 recipients per email, and the visible To address is one of them. */
export const MAX_BCC = 49;

/**
 * The visible recipient of a group email, so students never see each other's address. Bounces are
 * matched to accounts by the To address (endpoints/webhooks/resend_POST), so it must not be a user's.
 */
export const GROUP_TO = "hello+downloads@testkart.in";

/** Answers every waiting request for a note. Returns the students who were waiting, to email after the commit. */
export async function settleDownloadRequests(
  trx: Transaction<DB>,
  productId: number,
  decision: DownloadDecision
): Promise<number[]> {
  const settled = await trx
    .updateTable("digitalProductDownloadRequests")
    .set({ status: decision, decidedAt: new Date() })
    .where("productId", "=", productId)
    .where("status", "=", "pending")
    .returning("studentId")
    .execute();
  return settled.map((row) => row.studentId);
}

type Recipient = { email: string | null; name: string | null };

/** Leaves out closed accounts, bounced addresses and students whose access to the note has ended. */
export const decisionRecipientsQuery = (executor: Kysely<DB>, productId: number, studentIds: number[]) =>
  executor
    .selectFrom("students")
    .select(["students.email", "students.displayName as name"])
    .where("students.id", "in", studentIds)
    .where((eb) => eb.or([eb("students.isActive", "is", null), eb("students.isActive", "=", true)]))
    .where("students.emailBouncedAt", "is", null)
    .where((eb) =>
      eb.exists(
        eb
          .selectFrom("digitalProductPurchases")
          .select("digitalProductPurchases.id")
          .whereRef("digitalProductPurchases.studentId", "=", "students.id")
          .where("digitalProductPurchases.productId", "=", productId)
          .where(activeAccessSql("digitalProductPurchases.accessExpiresAt"))
      )
    );

/** Phone sign-ups can hold a <mobile>@mail.testkart.in address that nobody reads. */
export const usableEmail = (email: string | null): string | null => {
  const clean = email?.trim().toLowerCase();
  return clean && !clean.endsWith("@mail.testkart.in") ? clean : null;
};

export const studentGreeting = (name: string | null | undefined): string =>
  name && !isPlaceholderDisplayName(name) ? `Hi ${name.trim()},` : "Hi,";

/** One student gets a direct email. Several share one email with everyone in BCC, split only at the recipient limit. */
export function buildDownloadDecisionEmails(args: {
  decision: DownloadDecision;
  productId: number;
  noteTitle: string;
  teacherName: string;
  recipients: Recipient[];
}): SendEmailParams[] {
  const byEmail = new Map<string, string | null>();
  for (const recipient of args.recipients) {
    const email = usableEmail(recipient.email);
    if (email && !byEmail.has(email)) byEmail.set(email, recipient.name);
  }
  const emails = [...byEmail.keys()];
  if (emails.length === 0) return [];

  const approved = args.decision === "approved";
  const greeting = studentGreeting(emails.length === 1 ? byEmail.get(emails[0]) : null);
  const teacher = args.teacherName.trim() || "Your teacher";
  const subject = approved ? `You can now download: ${args.noteTitle}` : `Download request declined: ${args.noteTitle}`;
  const body = approved
    ? `You asked to download "${args.noteTitle}". ${teacher} has allowed it, so you can now download this note from your Testkart account.`
    : `You asked to download "${args.noteTitle}". ${teacher} has decided to keep downloads off for this note. You can still read it on Testkart as before.`;
  const url = `${SITE_ORIGIN}/student/shop/${args.productId}`;
  const ctaLabel = approved ? "Open and download" : "Read the note";

  const html = getBrandedEmailHtml({
    title: subject,
    preheaderText: approved ? `${teacher} has allowed downloads for this note.` : `${teacher} is keeping downloads off for this note.`,
    audience: "student",
    campaign: `student_download_request_${args.decision}`,
    eyebrow: "Download request",
    accent: approved ? "success" : "info",
    heading: approved ? "Your download request was allowed" : "Your download request was declined",
    bodyHtml: `<p style="margin:0">${escapeEmailHtml(greeting)}</p><p style="margin:12px 0 0">${escapeEmailHtml(body)}</p>`,
    ctaLabel,
    ctaUrl: url,
  });
  const text = `${greeting}\n\n${body}\n\n${ctaLabel}: ${url}`;

  if (emails.length === 1) return [{ to: emails[0], subject, html, text }];
  const messages: SendEmailParams[] = [];
  for (let i = 0; i < emails.length; i += MAX_BCC) {
    messages.push({ to: GROUP_TO, bcc: emails.slice(i, i + MAX_BCC), subject, html, text });
  }
  return messages;
}

/**
 * Tells the students from settleDownloadRequests what the teacher decided. Call it after the commit and
 * await it: Floot drops a send that is still running when the handler returns. Never throws.
 */
export async function emailDownloadDecision(
  productId: number,
  decision: DownloadDecision,
  studentIds: number[]
): Promise<void> {
  if (studentIds.length === 0) return;
  try {
    const note = await db
      .selectFrom("digitalProducts")
      .innerJoin("teachers", "teachers.id", "digitalProducts.teacherId")
      .select(["digitalProducts.title", "teachers.displayName as teacherName"])
      .where("digitalProducts.id", "=", productId)
      .executeTakeFirst();
    if (!note) return;

    const students = await decisionRecipientsQuery(db, productId, studentIds).execute();

    const messages = buildDownloadDecisionEmails({
      decision,
      productId,
      noteTitle: note.title,
      teacherName: note.teacherName ?? "",
      recipients: students,
    });
    for (const message of messages) {
      const result = await sendEmail(message);
      if (!result.success) console.error(`Download decision email for note ${productId} was not sent`);
    }
  } catch (error) {
    console.error(`Failed to email the download decision for note ${productId}:`, error);
  }
}
