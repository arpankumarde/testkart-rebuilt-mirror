import superjson from "superjson";
import { db } from "./db";

/**
 * Teacher sign-up and sign-in need a real Turnstile check (19 Dec 2026).
 *
 * The OTP send endpoints let a request without a token through when it says it is the mobile app
 * (X-Testkart-Client: app) or is signed by TeachApp (helpers/otpSendTurnstile). Anyone can copy the
 * app header, and scripted teacher sign-ups were using the email OTP flow. So each OTP row records
 * how its send passed (send_check: valid, app_exempt, teachapp_signed or not_configured), and
 * creating or signing in to a teacher account only accepts a code whose send passed Cloudflare's
 * siteverify ("valid"). The teacher sign-up sends ask for a real token up front (strict mode), and
 * password sign-in to a teacher account needs a token too.
 *
 * New accounts by email (19 Dec 2026, evening): scripted student sign-ups then moved to the email
 * login and email sign-up routes with the copied app header and Gmail dot/plus variants of one inbox.
 * So creating ANY account from an emailed code now needs a send that passed Turnstile, or (students
 * only) a send TeachApp's server signed. Signing in to an existing student account by email still
 * works with the app header. Mobile OTP sign-ups are unchanged: the code goes by SMS to the number,
 * which the scripts never managed to receive.
 */

export type OtpKind = "email" | "mobile";

export const TEACHER_CHECK_MESSAGE =
  "Please complete the security check on testkart.in and request a new OTP.";

export const NEW_ACCOUNT_CHECK_MESSAGE =
  "To create a new account, please sign up on testkart.in or sign up with your mobile number.";

async function sendCheckOf(kind: OtpKind, otpId: number): Promise<string | null> {
  const row =
    kind === "email"
      ? await db.selectFrom("emailOtps").select("sendCheck").where("id", "=", otpId).executeTakeFirst()
      : await db.selectFrom("mobileOtps").select("sendCheck").where("id", "=", otpId).executeTakeFirst();
  return row?.sendCheck ?? null;
}

/**
 * True only when the OTP was sent after Cloudflare accepted a Turnstile token.
 *
 * existingAccount (20 Dec 2026): signing in to a teacher account that already exists also accepts
 * "valid_unbound" (a good token sent without the pre-clearance header, helpers/otpSendTurnstile), so a
 * teacher whose tab still runs the code from before that change can sign in. Creating an account, or a
 * choice that can create one, still needs "valid".
 */
export async function otpSendPassedTurnstile(
  kind: OtpKind,
  otpId: number,
  options?: { existingAccount?: boolean }
): Promise<boolean> {
  const check = await sendCheckOf(kind, otpId);
  return check === "valid" || (options?.existingAccount === true && check === "valid_unbound");
}

/**
 * Whether a code may create a new account on this side: a Turnstile-checked send for either side,
 * or a TeachApp-signed send for a student (TeachApp stores cannot show the widget; their server signs
 * each call with a shared secret, so the signature cannot be copied the way the app header can).
 */
export async function otpSendMayCreateAccount(kind: OtpKind, otpId: number, side: "student" | "teacher"): Promise<boolean> {
  const check = await sendCheckOf(kind, otpId);
  return check === "valid" || (side === "student" && check === "teachapp_signed");
}

export function teacherCheckRefusal(where: string, kind: OtpKind, otpId: number): Response {
  console.warn(`[teacher-turnstile] refused ${where} (${kind} otp ${otpId}): send had no valid Turnstile check`);
  return new Response(superjson.stringify({ error: TEACHER_CHECK_MESSAGE }), { status: 403 });
}

export function newAccountCheckRefusal(where: string, kind: OtpKind, otpId: number): Response {
  console.warn(`[new-account-turnstile] refused ${where} (${kind} otp ${otpId}): new account without a valid Turnstile check`);
  return new Response(superjson.stringify({ error: NEW_ACCOUNT_CHECK_MESSAGE }), { status: 403 });
}
