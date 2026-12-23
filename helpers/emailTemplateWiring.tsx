/**
 * Which email_templates rows are actually consulted at send time.
 *
 * Almost nothing is, any more. Student mail is built in code
 * (helpers/emailTemplates, emailTemplatesExtra and studentTemplateEmails) and
 * teacher/admin mail followed on 28-11-2026 (helpers/consoleTemplateEmails),
 * when both sides moved onto the revamped layout with tagged CTAs. The rows are
 * kept as the record of the copy, but editing one only changes an email if this
 * map says "live" - the masterclass mails are the ones left.
 *
 * This map is derived from a code audit, not from the database. Update it
 * whenever a send path moves between sendTemplateEmail and a code template.
 */

export type EmailTemplateWiringStatus = "live" | "hardcoded" | "no-trigger";

export type EmailTemplateWiring = {
  status: EmailTemplateWiringStatus;
  /** Where the mail is actually sent from, or why it is never sent. */
  source: string;
};

const CONSOLE = "helpers/consoleTemplateEmails";
const STUDENT_SIDE = `students get the version in helpers/studentTemplateEmails`;

export const EMAIL_TEMPLATE_WIRING: Record<string, EmailTemplateWiring> = {
  // Read from the database at send time - admin edits take effect.
  masterclass_confirmation: { status: "live", source: "endpoints/masterclasses/register_POST" },
  masterclass_reminder_1_day: { status: "live", source: "helpers/masterclassReminders" },
  masterclass_reminder_1_hour: { status: "live", source: "helpers/masterclassReminders" },

  // Rendered from a code template - edits here are ignored.
  account_closure_confirmation: { status: "hardcoded", source: `${CONSOLE}; ${STUDENT_SIDE}` },
  account_reactivated: { status: "hardcoded", source: `${CONSOLE}; ${STUDENT_SIDE}` },
  account_suspended: { status: "hardcoded", source: `${CONSOLE}; ${STUDENT_SIDE}` },
  bank_details_rejected: { status: "hardcoded", source: CONSOLE },
  bank_details_verified: { status: "hardcoded", source: CONSOLE },
  contact_form_acknowledgment: { status: "hardcoded", source: CONSOLE },
  contact_form_admin_alert: { status: "hardcoded", source: CONSOLE },
  content_review_approved: { status: "hardcoded", source: CONSOLE },
  content_review_rejected: { status: "hardcoded", source: CONSOLE },
  content_public_request_approved: { status: "hardcoded", source: CONSOLE },
  content_public_request_rejected: { status: "hardcoded", source: CONSOLE },
  promo_code_used: { status: "hardcoded", source: CONSOLE },
  support_reply_to_admin: { status: "hardcoded", source: CONSOLE },
  support_reply_to_teacher: { status: "hardcoded", source: CONSOLE },
  support_ticket_admin_notification: { status: "hardcoded", source: CONSOLE },
  verified_badge_granted: { status: "hardcoded", source: CONSOLE },
  mandate_cancelled: { status: "hardcoded", source: "emailTemplates.mandateCancelled" },
  new_purchase_notification: { status: "hardcoded", source: "emailTemplatesExtra.newPurchaseNotification" },
  new_review_received: { status: "hardcoded", source: "emailTemplatesExtra.newReviewReceived" },
  new_student_enrolled: { status: "hardcoded", source: "emailTemplates.newStudentEnrolled" },
  subscription_activated: { status: "hardcoded", source: "emailTemplates.subscriptionActivated" },
  subscription_cancelled: { status: "hardcoded", source: "emailTemplates.subscriptionCancelled" },
  subscription_payment_failed: { status: "hardcoded", source: "emailTemplates.subscriptionPaymentFailed" },
  subscription_renewed: { status: "hardcoded", source: "emailTemplates.subscriptionRenewed" },
  subscription_upgraded: { status: "hardcoded", source: "emailTemplates.subscriptionUpgraded" },
  withdrawal_processed: { status: "hardcoded", source: "emailTemplates.withdrawalProcessed" },
  withdrawal_requested: { status: "hardcoded", source: "emailTemplates.withdrawalRequested" },

  // No code path sends these at all.
  content_submitted_for_review: { status: "no-trigger", source: "Publishing goes draft to published with no review step" },
  password_reset: { status: "no-trigger", source: "Student and teacher login is OTP-based; the admin reset email is built in code" },
  welcome_teacher: {
    status: "no-trigger",
    source: "Replaced by email 1 of the teacher onboarding sequence, built in helpers/teacherOnboardingContent",
  },
};

export const getEmailTemplateWiring = (
  templateKey: string
): EmailTemplateWiring =>
  EMAIL_TEMPLATE_WIRING[templateKey] ?? {
    status: "no-trigger",
    source: "Not referenced anywhere in the codebase",
  };

export const WIRING_LABELS: Record<
  EmailTemplateWiringStatus,
  { label: string; description: string }
> = {
  live: {
    label: "Live",
    description: "Read from this table when the email is sent. Your edits go out to users.",
  },
  hardcoded: {
    label: "In code",
    description:
      "This email is sent, but its copy and layout come from a code template in the codebase. Editing it here has no effect.",
  },
  "no-trigger": {
    label: "Never sent",
    description:
      "No code path sends this email. The row is a placeholder for a flow that does not exist yet.",
  },
};

/**
 * Emails that bypass this table entirely. They are composed inline with
 * helpers/emailBaseTemplate and sent straight through helpers/sendEmail, so
 * they have no row here and cannot be edited from the admin screen.
 */
export const UNMANAGED_EMAILS: { name: string; source: string }[] = [
  { name: "Login OTP", source: "endpoints/auth/email-login/send-otp_POST" },
  { name: "Signup OTP", source: "endpoints/auth/email-signup/send-otp_POST" },
  { name: "Email verification OTP", source: "endpoints/auth/send-email-otp_POST" },
  { name: "Claim link for imported accounts", source: "helpers/importedAccountClaimEmail" },
  { name: "Admin password reset", source: "endpoints/admin/password-reset/request_POST" },
  { name: "Admin alerts (verification, withdrawals)", source: "helpers/sendAdminNotification" },
  { name: "Support ticket and reply alerts", source: "endpoints/teacher/support/thread/*, endpoints/admin/support/thread/reply_POST" },
  { name: "New order alert to transactions@", source: "helpers/sendOrderConfirmationEmails" },
  { name: "Job application alert", source: "endpoints/careers/apply_POST" },
  { name: "Teacher onboarding sequence", source: "helpers/teacherOnboardingContent" },
  { name: "All student order and enrolment emails", source: "helpers/emailTemplates, emailTemplatesExtra" },
  { name: "Study note download request, to the teacher and the student", source: "helpers/downloadRequestEmail" },
  { name: "Study note download request allowed or declined, to the students", source: "helpers/downloadDecision" },
];
