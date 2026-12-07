import { sendEmail } from "./sendEmail";
import {
  escapeEmailHtml as esc,
  formatEmailRupees as rupees,
  getBrandedEmailHtml,
  type EmailTableRow,
  type EmailTone,
} from "./emailBaseTemplate";

const ADMIN_EMAIL = "teamtestkart@gmail.com";

export type AdminNotificationType =
  | "teacher_verification"
  | "student_verification"
  | "teacher_withdrawal"
  | "student_withdrawal"
  | "teacher_withdrawal_cancelled"
  | "student_withdrawal_cancelled"
  | "business_application";

export interface AdminNotificationDetails {
  userName: string;
  userEmail?: string | null;
  userId: number;
  amount?: number;
}

type NotificationCopy = {
  subject: string;
  eyebrow: string;
  tone: EmailTone;
  heading: string;
  /** Takes the name (escaped, possibly wrapped in <strong>) and the formatted amount. */
  line: (name: string, amount: string) => string;
  link: string;
};

// Something to act on is blue; a cancellation, which means do not pay, is butter.
const COPY: Record<AdminNotificationType, NotificationCopy> = {
  teacher_verification: {
    subject: "New teacher verification request",
    eyebrow: "Bank details",
    tone: "blue",
    heading: "A teacher submitted bank details",
    line: (name) => `${name} submitted bank details for verification.`,
    link: "/admin/teachers/bank-details",
  },
  student_verification: {
    subject: "New student verification request",
    eyebrow: "Bank details",
    tone: "blue",
    heading: "A student submitted bank details",
    line: (name) => `${name} submitted bank details for verification.`,
    link: "/admin/students/bank-details",
  },
  teacher_withdrawal: {
    subject: "New teacher withdrawal request",
    eyebrow: "Withdrawal",
    tone: "mint",
    heading: "A teacher requested a withdrawal",
    line: (name, amount) => `${name} requested a withdrawal of ${amount}.`,
    link: "/admin/teachers/withdrawals",
  },
  student_withdrawal: {
    subject: "New student withdrawal request",
    eyebrow: "Withdrawal",
    tone: "mint",
    heading: "A student requested a withdrawal",
    line: (name, amount) => `${name} requested a withdrawal of ${amount}.`,
    link: "/admin/students/withdrawals",
  },
  teacher_withdrawal_cancelled: {
    subject: "Teacher withdrawal request cancelled",
    eyebrow: "Withdrawal cancelled",
    tone: "butter",
    heading: "A teacher cancelled a withdrawal",
    line: (name, amount) =>
      `${name} cancelled their withdrawal request of ${amount}. Do not pay it out.`,
    link: "/admin/teachers/withdrawals",
  },
  student_withdrawal_cancelled: {
    subject: "Student withdrawal request cancelled",
    eyebrow: "Withdrawal cancelled",
    tone: "butter",
    heading: "A student cancelled a withdrawal",
    line: (name, amount) =>
      `${name} cancelled their withdrawal request of ${amount}. Do not pay it out.`,
    link: "/admin/students/withdrawals",
  },
  business_application: {
    subject: "New Business plan application",
    eyebrow: "Business plan",
    tone: "blue",
    heading: "A teacher applied for the Business plan",
    line: (name) => `${name} applied for the Business plan. Their account details are in the application.`,
    link: "/admin/subscriptions?tab=business",
  },
};

/**
 * Sends a notification email to the admin team for critical platform events.
 * This is a fire-and-forget server-side helper. It catches and logs errors internally.
 */
export const sendAdminNotification = async (
  type: AdminNotificationType,
  details: AdminNotificationDetails
): Promise<void> => {
  try {
    const copy = COPY[type];
    const amount = details.amount ? rupees(details.amount) : "";

    const tableRows: EmailTableRow[] = [
      { label: "Name", value: esc(details.userName), emphasize: true },
      { label: "User ID", value: String(details.userId) },
      ...(details.userEmail ? [{ label: "Email", value: esc(details.userEmail) }] : []),
      ...(details.amount ? [{ label: "Amount", value: amount }] : []),
    ];

    const html = getBrandedEmailHtml({
      title: copy.subject,
      audience: "admin",
      campaign: `admin_${type}`,
      eyebrow: copy.eyebrow,
      tone: copy.tone,
      heading: copy.heading,
      bodyHtml: `<p style="margin:0;">${copy.line(`<strong>${esc(details.userName)}</strong>`, amount)}</p>`,
      table: tableRows,
      ctaLabel: "Open in admin",
      ctaUrl: `https://testkart.in${copy.link}`,
    });

    const result = await sendEmail({
      to: ADMIN_EMAIL,
      subject: copy.subject,
      html,
      text: `${copy.line(details.userName, amount)} User ID ${details.userId}. https://testkart.in${copy.link}`,
    });

    if (!result.success) {
      console.error(`Failed to send admin notification (${type}):`, result.error);
    } else {
      console.log(`Successfully sent admin notification (${type}) for user ID ${details.userId}`);
    }
  } catch (error) {
    console.error(`Unexpected error while sending admin notification (${type}):`, error);
  }
};
