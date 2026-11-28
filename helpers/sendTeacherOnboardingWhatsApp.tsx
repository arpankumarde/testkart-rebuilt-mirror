import { WAPLIFY_ENDPOINT } from "./_publicConfigs";
import { syncWaplifyContact, toWaplifyPhone } from "./syncWaplifyContact";

const API_BASE = `${WAPLIFY_ENDPOINT}/api/v1`;
/** UTILITY account-setup message (approved by Meta); takes the teacher's name as {{1}}. */
const UTILITY_TEMPLATE = "teacher_account_ready";
const MEDIA_URL = "https://cdn.testkart.in/platform/marketing/teacher-onboarding.jpg";
const TIMEOUT_MS = 4000;

/**
 * Saves a newly signed-up teacher as a Waplify contact tagged "Teacher"
 * (helpers/syncWaplifyContact), then sends the "teacher_account_ready"
 * utility template with the welcome image. There is no fallback template.
 * Never throws, and each Waplify call gives up after 4 seconds, so a Waplify
 * outage or a bad number can never fail the signup. A failed contact step
 * still lets the message go out.
 * Await it after the account is created: Floot refuses fetches started after
 * the handler returns.
 */
export async function sendTeacherOnboardingWhatsApp(params: {
  userId: number;
  mobileNumber: string | null | undefined;
  name: string | null | undefined;
  email?: string | null;
}): Promise<void> {
  try {
    const apiKey = process.env.WAPLIFY_API_KEY;
    if (!apiKey) {
      console.warn("[teacher-whatsapp] WAPLIFY_API_KEY is not set, skipping");
      return;
    }
    if (!params.mobileNumber) return;

    const phone = toWaplifyPhone(params.mobileNumber);
    if (!phone) {
      console.warn(`[teacher-whatsapp] user ${params.userId}: mobile number is not a valid Indian number, skipping`);
      return;
    }

    const rawName = params.name?.trim() ?? "";
    const name = rawName && !/^User_\d+$/.test(rawName) ? rawName : "Teacher";

    await syncWaplifyContact(params.userId);

    const sent = await fetch(`${API_BASE}/messages/send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        template_name: UTILITY_TEMPLATE,
        contact_phone: phone,
        contact_name: name,
        body_data: { "1": name.split(/\s+/)[0].slice(0, 60) },
        media_url: MEDIA_URL,
        retry_on_failure: true,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (sent.ok) {
      console.log(`[teacher-whatsapp] user ${params.userId}: onboarding message sent (${UTILITY_TEMPLATE})`);
    } else {
      const text = await sent.text().catch(() => "");
      console.error(`[teacher-whatsapp] user ${params.userId}: message send failed (${sent.status} ${text.slice(0, 500)})`);
    }
  } catch (error) {
    console.error(`[teacher-whatsapp] user ${params.userId}: send failed`, error);
  }
}
