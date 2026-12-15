import { escapeEmailHtml, getBrandedEmailHtml } from "./emailBaseTemplate";
import { sendEmail, type SendEmailResult } from "./sendEmail";

type StoreMessageEmail = {
  teacherName: string;
  storeName: string;
  name: string;
  email: string;
  phone: string;
  message: string;
};

export function renderStoreMessageEmail({ teacherName, storeName, name, email, phone, message }: StoreMessageEmail) {
  const sender = name.replace(/\s+/g, " ");
  const subject = `New message from ${sender} on ${storeName}`;
  const intro = `Hi ${teacherName || "there"}, someone wrote to you from the Contact page of your website. Reply to this email to answer them.`;
  return {
    subject,
    html: getBrandedEmailHtml({
      title: subject,
      preheaderText: message.replace(/\s+/g, " ").slice(0, 100),
      audience: "teacher",
      heading: "New message from your website",
      bodyHtml:
        `<p style="margin:0">${escapeEmailHtml(intro)}</p>` +
        `<p style="margin:16px 0 0">${escapeEmailHtml(message).replace(/\r?\n/g, "<br>")}</p>`,
      table: [
        { label: "Name", value: escapeEmailHtml(sender), emphasize: true },
        { label: "Email", value: escapeEmailHtml(email) },
        ...(phone ? [{ label: "Phone", value: escapeEmailHtml(phone) }] : []),
      ],
      footerNote: "Testkart has not checked who sent this message. Do not share passwords or sign-in codes.",
    }),
    text: `${intro}\n\n${message}\n\nName: ${sender}\nEmail: ${email}${phone ? `\nPhone: ${phone}` : ""}`,
  };
}

export const sendStoreMessageEmail = ({
  to,
  idempotencyKey,
  ...details
}: StoreMessageEmail & { to: string; idempotencyKey: string }): Promise<SendEmailResult> =>
  sendEmail({ to, replyTo: details.email, idempotencyKey, ...renderStoreMessageEmail(details) });
