import { Resend } from "resend";
import { FROM_EMAIL } from "./_publicConfigs";

// Lazy-initialize Resend to avoid accessing process.env at module scope
// (process.env is only available on the server-side in Floot).
let _resend: Resend | null = null;
function getResend() {
  if (!_resend) {
    _resend = new Resend(process.env.RESEND_API_KEY);
  }
  return _resend;
}

export type SendEmailParams = {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  attachments?: {
    content?: string | Buffer;
    filename?: string | false | undefined;
    path?: string;
  }[];
  /** Display name in the From header. Defaults to "Testkart". */
  fromName?: string;
  /** Sending address, on a domain verified in Resend. Defaults to FROM_EMAIL. */
  fromAddress?: string;
  headers?: Record<string, string>;
  tags?: { name: string; value: string }[];
  /** Resend drops a repeat send with the same key for 24 hours. */
  idempotencyKey?: string;
};

function isRateLimited(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { name?: string; statusCode?: number };
  return e.name === "rate_limit_exceeded" || e.statusCode === 429;
}

export type SendEmailResult =
  | { success: true; data: any }
  | { success: false; error: any };

/**
 * Sends an email using the Resend SDK.
 * This function should only be called from server-side code (endpoints).
 */
export const sendEmail = async ({
  to,
  subject,
  html,
  text,
  replyTo,
  cc,
  bcc,
  attachments,
  fromName,
  fromAddress,
  headers,
  tags,
  idempotencyKey,
}: SendEmailParams): Promise<SendEmailResult> => {
  if (!process.env.RESEND_API_KEY) {
    console.error("RESEND_API_KEY is not defined in environment variables.");
    return {
      success: false,
      error: new Error("Email service configuration missing"),
    };
  }

  try {
    const payload = {
      from: `${fromName ?? "Testkart"} <${fromAddress ?? FROM_EMAIL}>`,
      to,
      subject,
      html,
      text,
      replyTo,
      cc,
      bcc,
      attachments,
      headers,
      tags,
    };
    const options = idempotencyKey ? { idempotencyKey } : undefined;

    // Resend allows 10 requests a second; a rate-limited send was never accepted, so it is safe to retry.
    let data = await getResend().emails.send(payload, options);
    for (let attempt = 1; attempt <= 3 && isRateLimited(data.error); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt + Math.random() * 400));
      data = await getResend().emails.send(payload, options);
    }

    if (data.error) {
      console.error("Resend API Error:", data.error);
      return { success: false, error: data.error };
    }

    return { success: true, data };
  } catch (error) {
    console.error("Failed to send email:", error);
    return { success: false, error };
  }
};
