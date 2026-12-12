import { verifyTurnstileToken, type TurnstileCheckResult } from "./verifyTurnstileToken";
import { verifyTeachAppCall } from "./teachAppSignature";
import { isCloudflareIp, normalizeIp } from "./trustedClientIp";

export const APP_CLIENT_HEADER = "x-testkart-client";

/**
 * Sent by the web client (helpers/authRequest) on every OTP send that carries a Turnstile token.
 *
 * 20 Dec 2026: probe teachers 31246 and 31250 got in with tokens Cloudflare accepted. Turnstile
 * analytics show each token was solved by a headless Linux Chrome in the US, while the code was
 * requested from an Indian IP and over Tor: the token came from a solving machine that served its
 * own copy of the page under the testkart.in name, so siteverify's hostname check passed.
 *
 * A token alone cannot be tied to the caller. Cloudflare's cf_clearance cookie can: with Turnstile
 * pre-clearance on, solving the widget on testkart.in also sets cf_clearance, tied to that browser
 * and device. A WAF rule on testkart.in managed-challenges every OTP send carrying this header, so
 * only a browser that solved the widget itself gets through. Sends that can create an account
 * (strict mode) must carry the header, so a script cannot drop it to dodge the WAF rule.
 *
 * Until the widget's pre-clearance and the WAF rule are on, the header is only present, not checked
 * at the edge, so this file is safe to publish first.
 */
export const PRECLEARED_HEADER = "x-testkart-precleared";

/**
 * valid_unbound: Cloudflare accepted the token but the request did not carry the pre-clearance
 * header (an older app build, or a script). It still sends a sign-in code to an existing student,
 * but helpers/teacherTurnstileGate only counts "valid", so it cannot reach or create a teacher
 * account or create an account by email.
 */
export type OtpSendTurnstileResult =
  | TurnstileCheckResult
  | { status: "app_exempt" }
  | { status: "teachapp_signed" }
  | { status: "valid_unbound" };

/**
 * Cloudflare marks Tor exits with country "T1". CF-IPCountry is trusted only when the request came
 * through Cloudflare (same rule as helpers/trustedClientIp for CF-Connecting-IP).
 */
export function isTorRequest(request: Request): boolean {
  const edge = normalizeIp(request.headers.get("x-floot-client-ip"));
  if (!edge || !isCloudflareIp(edge)) return false;
  return request.headers.get("cf-ipcountry")?.trim().toUpperCase() === "T1";
}

/**
 * The Turnstile check for the four OTP send endpoints (mobile and email, login and signup).
 *
 * The Expo app from 5.0.0 has no captcha: it sends `X-Testkart-Client: app` and no token, and is
 * let through on the per-number, per-IP and per-address OTP rate limits alone. The header can be
 * copied by any client, so those limits are the real defense for this path.
 *
 * Teacher stores on *.teachapp.in cannot load Testkart's widget, so a call TeachApp's server signed
 * (helpers/teachAppSignature) skips it too. The signature carries the student's own address, so the
 * per-IP limits still apply to each student rather than to the TeachApp server.
 *
 * Earlier app builds and the web still send a token and no app header, so they are verified as
 * before. A request that carries a token is always verified, header or not.
 */
export async function checkOtpSendTurnstile(
  request: Request,
  token: string | null | undefined,
  remoteIp?: string | null,
  options?: { strict?: boolean; allowTeachApp?: boolean; allowAppHeader?: boolean }
): Promise<OtpSendTurnstileResult> {
  // Sends that can create an account (helpers/teacherTurnstileGate): no app pass, and a missing secret
  // refuses. allowTeachApp keeps the TeachApp-signed pass for student sign-ups from teacher stores.
  if (options?.strict) {
    if (options.allowTeachApp && !token && (await verifyTeachAppCall(request))) {
      return { status: "teachapp_signed" };
    }
    if (isTorRequest(request)) {
      console.warn("[new-account-turnstile] refused a send that can create an account: Tor exit");
      return { status: "invalid", reason: "rejected" };
    }
    if (token && request.headers.get(PRECLEARED_HEADER) !== "1") {
      console.warn("[new-account-turnstile] refused a send that can create an account: token without the pre-clearance header");
      return { status: "invalid", reason: "rejected" };
    }
    const result = await verifyTurnstileToken(token, remoteIp);
    return result.status === "not_configured" ? { status: "invalid", reason: "missing" } : result;
  }
  // allowAppHeader false: a script copied the app header to have sign-in codes emailed with no check at
  // all (20 Dec 2026), and a script can read an inbox where it cannot receive an SMS. Email login passes
  // false unless the address belongs to student accounts only (21 Dec 2026), so the Expo app can still
  // email a sign-in code to an existing student. Mobile sends keep the app pass.
  if (options?.allowAppHeader !== false && !token && request.headers.get(APP_CLIENT_HEADER) === "app") {
    return { status: "app_exempt" };
  }
  if (!token && (await verifyTeachAppCall(request))) {
    return { status: "teachapp_signed" };
  }
  const result = await verifyTurnstileToken(token, remoteIp);
  if (result.status === "valid" && request.headers.get(PRECLEARED_HEADER) !== "1") {
    return { status: "valid_unbound" };
  }
  return result;
}
