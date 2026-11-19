// Teacher and admin service emails that used to be rows of the email_templates
// table. They now live in code and render through the revamped layout with a
// tagged call-to-action; the stored rows are no longer read for these keys, so
// editing them in the admin panel changes nothing - which is what
// helpers/emailTemplateWiring reports on the Email templates screen.
//
// Student mail is unchanged: helpers/studentTemplateEmails holds the student
// versions, including the three account-status keys shared with this file. A
// template with no code version on either side still comes from the database
// (the masterclass mails).
//
// {{placeholders}} are filled from the values the caller passes. In the HTML
// they are escaped and their line breaks become <br>, so callers pass plain
// text; in the subject, the text part and a URL they are filled as they are.
import {
  escapeEmailHtml,
  getBrandedEmailHtml,
  type BrandedEmailOptions,
  type EmailAudience,
  type EmailTableRow,
  type EmailTone,
} from "./emailBaseTemplate";

/** Reads a placeholder, escaped for HTML. Returns "" when the caller left it out. */
type Escaped = (key: string) => string;

export type ConsoleTemplateEmail = {
  audience: Exclude<EmailAudience, "student">;
  tone?: EmailTone;
  eyebrow?: string;
  subject: string;
  preheader?: string;
  heading?: string;
  bodyHtml: (e: Escaped) => string;
  table?: (e: Escaped) => EmailTableRow[];
  ctaLabel?: string;
  ctaUrl?: string;
  text: string;
};

const TEACHER_DASHBOARD = "https://testkart.in/teacher/dashboard";
const ADMIN_SUPPORT = "https://testkart.in/admin/support";

// Inline links inside a body, in the layout's ink rather than the old brand orange.
const link = (href: string, label: string) =>
  `<a href="${href}" style="color:#21283B;font-weight:600;text-decoration:underline;">${label}</a>`;

// Reviewer notes and other quoted text. A full thin border, never a side rule.
const quote = (html: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FAF6F0" style="margin:16px 0 0;background-color:#FAF6F0;border:1px solid #E4DFD7;border-radius:12px;border-collapse:separate;"><tr><td style="padding:14px 16px;font-size:15px;line-height:1.6;color:#3D4351;">${html}</td></tr></table>`;

export const CONSOLE_TEMPLATE_EMAILS: Record<string, ConsoleTemplateEmail> = {
  // --- Account status. These can reach a student or a teacher; the student
  // version lives in helpers/studentTemplateEmails, so this is the teacher one. ---

  account_closure_confirmation: {
    audience: "neutral",
    tone: "peach",
    eyebrow: "Account closed",
    subject: "Your Testkart account has been closed",
    preheader: "Write to us within 30 days if this was a mistake.",
    heading: "Your account is closed",
    bodyHtml: (e) => `
      <p style="margin:0 0 12px;">Hi ${e("displayName")},</p>
      <p style="margin:0;">Your Testkart account has been closed. If this was a mistake, write to ${link("mailto:support@testkart.in", "support@testkart.in")} within 30 days and we can look into it.</p>
    `,
    text: "Hi {{displayName}}, your Testkart account has been closed. Contact support@testkart.in within 30 days if this was a mistake.",
  },

  account_reactivated: {
    audience: "neutral",
    tone: "sage",
    eyebrow: "Account reactivated",
    subject: "Your Testkart account is active again",
    preheader: "You can sign in again.",
    heading: "Welcome back",
    bodyHtml: (e) => `
      <p style="margin:0 0 12px;">Hi ${e("displayName")},</p>
      <p style="margin:0;">Your Testkart account has been reactivated. You can sign in again and pick up where you left off.</p>
    `,
    ctaLabel: "Log in",
    ctaUrl: "https://testkart.in/login",
    text: "Hi {{displayName}}, your Testkart account has been reactivated. Log in at https://testkart.in/login",
  },

  account_suspended: {
    audience: "neutral",
    tone: "peach",
    eyebrow: "Account update",
    subject: "Your Testkart account has been {{actionPast}}",
    heading: "{{actionTitle}}",
    bodyHtml: (e) => `
      <p style="margin:0 0 12px;">Hi ${e("displayName")},</p>
      <p style="margin:0 0 14px;">${e("statusLine")}</p>
      <p style="margin:0 0 4px;font-weight:600;color:#21283B;">Reason</p>
      <p style="margin:0 0 14px;">${e("reason")}</p>
      <p style="margin:0 0 14px;">While your account is ${e("actionPast")}, you cannot sign in or open your purchases. The policy below explains what happens to your purchases, Tcoins, wallet balance and earnings.</p>
      <p style="margin:0;">To appeal, email ${link("mailto:ham@testkart.in", "ham@testkart.in")} from the email address on your account within 30 days. Tell us why the decision should change and include any evidence.</p>
    `,
    ctaLabel: "Read the suspension policy",
    ctaUrl: "https://testkart.in/account-suspension",
    text: "Hi {{displayName}}, {{statusLine}} Reason: {{reasonText}} While your account is {{actionPast}}, you cannot sign in or open your purchases. Account Suspension Policy: https://testkart.in/account-suspension. To appeal, email ham@testkart.in from the email address on your account within 30 days.",
  },

  // --- Teacher: payouts ---

  bank_details_verified: {
    audience: "teacher",
    tone: "mint",
    eyebrow: "Bank details",
    subject: "Your bank details are verified",
    preheader: "You can request a withdrawal now.",
    heading: "Your bank details are verified",
    bodyHtml: (e) => `
      <p style="margin:0 0 12px;">Hi ${e("displayName")},</p>
      <p style="margin:0;">Your bank account is verified. You can request a withdrawal whenever your balance is ready.</p>
    `,
    ctaLabel: "Request a withdrawal",
    ctaUrl: "https://testkart.in/teacher/earnings",
    text: "Hi {{displayName}}, your bank details are verified. You can now request withdrawals: https://testkart.in/teacher/earnings",
  },

  bank_details_rejected: {
    audience: "teacher",
    tone: "peach",
    eyebrow: "Bank details",
    subject: "Your bank details could not be verified",
    preheader: "Add the correct details and submit them again.",
    heading: "Your bank details need a change",
    bodyHtml: (e) => `
      <p style="margin:0 0 12px;">Hi ${e("displayName")},</p>
      <p style="margin:0 0 12px;">We could not verify the bank account on your payout settings.</p>
      <p style="margin:0 0 4px;font-weight:600;color:#21283B;">Reason</p>
      <p style="margin:0;">${e("reason")}</p>
    `,
    ctaLabel: "Update bank details",
    ctaUrl: "https://testkart.in/teacher/settings",
    text: "Hi {{displayName}}, your bank details were rejected. Reason: {{reason}}. Please re-submit at https://testkart.in/teacher/settings",
  },

  // --- Teacher: content review ---

  content_review_approved: {
    audience: "teacher",
    tone: "sage",
    eyebrow: "Content review",
    subject: 'Your {{contentType}} "{{contentTitle}}" is approved',
    preheader: "It is live on Testkart now.",
    heading: "Approved, {{displayName}}",
    bodyHtml: (e) => `
      <p style="margin:0;"><strong>${e("contentTitle")}</strong> is live on Testkart. Students can find it and enrol from today.</p>
    `,
    ctaLabel: "Open my dashboard",
    ctaUrl: TEACHER_DASHBOARD,
    text: 'Great news, {{displayName}}! Your {{contentType}} "{{contentTitle}}" has been approved and is now live on Testkart. Visit your dashboard at https://testkart.in/teacher/dashboard',
  },

  content_review_rejected: {
    audience: "teacher",
    tone: "butter",
    eyebrow: "Content review",
    subject: 'Your {{contentType}} "{{contentTitle}}" needs changes',
    preheader: "Read the reviewer notes and submit it again.",
    heading: "Changes needed",
    bodyHtml: (e) => {
      const notes = e("adminNotes");
      return `
      <p style="margin:0 0 12px;">Hi ${e("displayName")},</p>
      <p style="margin:0;">We reviewed your ${e("contentType")} <strong>${e("contentTitle")}</strong> and could not approve it yet.</p>
      ${notes ? quote(`<strong style="color:#21283B;">Reviewer notes</strong><br>${notes}`) : ""}
      <p style="margin:16px 0 0;">Make the changes and submit it for review again.</p>
    `;
    },
    ctaLabel: "Open my {{contentType}}",
    ctaUrl: "{{fixUrl}}",
    text: 'Hi {{displayName}}, your {{contentType}} "{{contentTitle}}" was reviewed but could not be approved. Reviewer notes: {{adminNotes}}. Make the necessary changes and submit it again: {{fixUrl}}',
  },

  content_public_request_approved: {
    audience: "teacher",
    tone: "sage",
    eyebrow: "Visibility",
    subject: 'Your {{contentType}} "{{contentTitle}}" is now public',
    preheader: "Students can find it in search and on your profile.",
    heading: "It is public now",
    bodyHtml: (e) => `
      <p style="margin:0 0 12px;">Hi ${e("displayName")},</p>
      <p style="margin:0;"><strong>${e("contentTitle")}</strong> is public. Students can find it in search, on category pages and on your profile.</p>
    `,
    ctaLabel: "Open my dashboard",
    ctaUrl: TEACHER_DASHBOARD,
    text: 'Great news, {{displayName}}! Your {{contentType}} "{{contentTitle}}" was approved and is now public. Students can find it in search, category pages and your profile. Visit your dashboard at https://testkart.in/teacher/dashboard',
  },

  content_public_request_rejected: {
    audience: "teacher",
    tone: "butter",
    eyebrow: "Visibility",
    subject: 'Your request to list "{{contentTitle}}" publicly needs changes',
    preheader: "It stays live as unlisted, and its link keeps working.",
    heading: "Changes needed",
    bodyHtml: (e) => {
      const notes = e("adminNotes");
      return `
      <p style="margin:0 0 12px;">Hi ${e("displayName")},</p>
      <p style="margin:0;">Your request to list the ${e("contentType")} <strong>${e("contentTitle")}</strong> publicly was not approved. It stays live as unlisted, and its link keeps working.</p>
      ${notes ? quote(`<strong style="color:#21283B;">Reviewer notes</strong><br>${notes}`) : ""}
      <p style="margin:16px 0 0;">Make the changes, then request public listing again from the Visibility section.</p>
    `;
    },
    ctaLabel: "Open my {{contentType}}",
    ctaUrl: "{{fixUrl}}",
    text: 'Hi {{displayName}}, your request to make the {{contentType}} "{{contentTitle}}" public was not approved. It stays live as Unlisted, and its link keeps working. Reviewer notes: {{adminNotes}}. Make the necessary changes, then request public listing again from the Visibility section: {{fixUrl}}',
  },

  // --- Teacher: sales and status ---

  promo_code_used: {
    audience: "teacher",
    tone: "mint",
    eyebrow: "Promo code",
    subject: "Your promo code {{promoCode}} was used",
    preheader: "A student bought with your code.",
    heading: "Your promo code was used",
    bodyHtml: (e) => `
      <p style="margin:0 0 12px;">Hi ${e("teacherName")},</p>
      <p style="margin:0;"><strong>${e("studentName")}</strong> used your promo code and saved on the purchase.</p>
    `,
    table: (e) => [
      { label: "Code", value: e("promoCode") },
      { label: "Student", value: e("studentName") },
      { label: "Discount", value: `₹${e("discountAmount")}`, emphasize: true },
    ],
    ctaLabel: "View my promo codes",
    ctaUrl: "https://testkart.in/teacher/promo-codes",
    text: 'Hi {{teacherName}}, {{studentName}} used your promo code "{{promoCode}}" for a ₹{{discountAmount}} discount. See https://testkart.in/teacher/promo-codes',
  },

  verified_badge_granted: {
    audience: "teacher",
    tone: "lavender",
    eyebrow: "Verification",
    subject: "You are now a verified teacher",
    preheader: "The verified badge is on your profile.",
    heading: "You are verified",
    bodyHtml: (e) => `
      <p style="margin:0 0 12px;">Hi ${e("displayName")},</p>
      <p style="margin:0;">Your account is now verified. The verified badge shows on your profile and beside everything you publish.</p>
    `,
    ctaLabel: "Open my dashboard",
    ctaUrl: TEACHER_DASHBOARD,
    text: "Hi {{displayName}}, you are now a verified teacher on Testkart. The badge shows on your profile and your content.",
  },

  support_reply_to_teacher: {
    audience: "teacher",
    tone: "blue",
    eyebrow: "Support",
    subject: "We replied to your ticket: {{subject}}",
    preheader: "Open the thread to read it and reply.",
    heading: "We replied to your ticket",
    bodyHtml: (e) => `
      <p style="margin:0 0 12px;">Hi ${e("teacherName")},</p>
      <p style="margin:0;">We have replied on <strong>${e("subject")}</strong>. Open the thread to read it and reply.</p>
    `,
    ctaLabel: "Open the ticket",
    ctaUrl: "https://testkart.in/teacher/support",
    text: 'Hi {{teacherName}}, we replied to your support ticket "{{subject}}". View it at https://testkart.in/teacher/support',
  },

  // --- Admin alerts ---

  contact_form_admin_alert: {
    audience: "admin",
    tone: "butter",
    eyebrow: "Contact form",
    subject: "New contact form submission from {{name}}",
    heading: "New contact form submission",
    bodyHtml: (e) => `
      <p style="margin:0;">${e("message")}</p>
    `,
    table: (e) => [
      { label: "Name", value: e("name"), emphasize: true },
      { label: "Email", value: e("email") },
    ],
    ctaLabel: "View submissions",
    ctaUrl: "https://testkart.in/admin/contact-submissions",
    text: "New contact form from {{name}} ({{email}}): {{message}}",
  },

  support_ticket_admin_notification: {
    audience: "admin",
    tone: "butter",
    eyebrow: "Support",
    subject: "New support ticket: {{subject}}",
    heading: "New support ticket",
    bodyHtml: (e) => `
      <p style="margin:0;"><strong>${e("teacherName")}</strong> opened a support ticket.</p>
    `,
    table: (e) => [
      { label: "Subject", value: e("subject"), emphasize: true },
      { label: "Category", value: e("category") },
      { label: "From", value: e("teacherName") },
    ],
    ctaLabel: "Open in admin",
    ctaUrl: ADMIN_SUPPORT,
    text: "New support ticket from {{teacherName}}: {{subject}} ({{category}}). Open it at https://testkart.in/admin/support",
  },

  support_reply_to_admin: {
    audience: "admin",
    tone: "blue",
    eyebrow: "Support",
    subject: "Teacher reply: {{subject}}",
    heading: "A teacher replied",
    bodyHtml: (e) => `
      <p style="margin:0;"><strong>${e("teacherName")}</strong> replied on <strong>${e("subject")}</strong>.</p>
    `,
    ctaLabel: "Open in admin",
    ctaUrl: ADMIN_SUPPORT,
    text: 'Teacher {{teacherName}} replied to "{{subject}}". Open it at https://testkart.in/admin/support',
  },

  // --- Shared ---

  contact_form_acknowledgment: {
    audience: "neutral",
    tone: "blue",
    eyebrow: "Support",
    subject: "We received your message",
    preheader: "Our team will reply within 24 to 48 hours.",
    heading: "We have your message",
    bodyHtml: (e) => `
      <p style="margin:0 0 12px;">Hi ${e("name")},</p>
      <p style="margin:0;">Thanks for writing to us. Our team will reply within 24 to 48 hours.</p>
    `,
    text: "Hi {{name}}, we received your message and will respond within 24-48 hours.",
  },
};

const escapeHtmlValue = (value: string): string =>
  escapeEmailHtml(value).replace(/\r?\n/g, "<br>");

/** Fills {{placeholders}} with the value as it is. For subjects, text parts and URLs. */
const fillRaw = (value: string, placeholders: Record<string, string>): string => {
  let out = value;
  for (const [key, replacement] of Object.entries(placeholders)) {
    out = out.split(`{{${key}}}`).join(replacement);
  }
  return out;
};

/** Fills {{placeholders}} with the escaped value. For anything that lands in HTML. */
const fillHtml = (value: string, placeholders: Record<string, string>): string => {
  let out = value;
  for (const [key, replacement] of Object.entries(placeholders)) {
    out = out.split(`{{${key}}}`).join(escapeHtmlValue(replacement));
  }
  return out;
};

const escapedReader = (placeholders: Record<string, string>): Escaped => (key) => {
  const value = placeholders[key];
  return value === undefined ? "" : escapeHtmlValue(value);
};

/**
 * Renders a teacher or admin template from code. Returns null when the key has
 * no code version, which tells the caller to fall back to the stored row.
 */
export const renderConsoleTemplateEmail = (
  templateKey: string,
  placeholders: Record<string, string>
): { subject: string; html: string; text: string } | null => {
  const template = CONSOLE_TEMPLATE_EMAILS[templateKey];
  if (!template) return null;

  const e = escapedReader(placeholders);
  const subject = fillRaw(template.subject, placeholders);

  const options: BrandedEmailOptions = {
    title: subject,
    audience: template.audience,
    campaign: templateKey,
    tone: template.tone,
    eyebrow: template.eyebrow,
    preheaderText: template.preheader
      ? fillHtml(template.preheader, placeholders)
      : undefined,
    heading: template.heading ? fillHtml(template.heading, placeholders) : undefined,
    bodyHtml: template.bodyHtml(e),
    table: template.table?.(e),
    ctaLabel: template.ctaLabel ? fillHtml(template.ctaLabel, placeholders) : undefined,
    ctaUrl: template.ctaUrl ? fillRaw(template.ctaUrl, placeholders) : undefined,
  };

  return {
    subject,
    html: getBrandedEmailHtml(options),
    text: fillRaw(template.text, placeholders),
  };
};
