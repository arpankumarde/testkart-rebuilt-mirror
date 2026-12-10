import { verifyTurnstileToken, type TurnstileCheckResult } from "./verifyTurnstileToken";
import { verifyTeachAppCall } from "./teachAppSignature";

export const APP_CLIENT_HEADER = "x-testkart-client";

export type OtpSendTurnstileResult = TurnstileCheckResult | { status: "app_exempt" } | { status: "teachapp_signed" };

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
 * Earlier app builds and the web still send a token and no header, so they are verified exactly
 * as before. A request that carries a token is always verified, header or not.
 */
export async function checkOtpSendTurnstile(
  request: Request,
  token: string | null | undefined,
  remoteIp?: string | null
): Promise<OtpSendTurnstileResult> {
  if (!token && request.headers.get(APP_CLIENT_HEADER) === "app") {
    return { status: "app_exempt" };
  }
  if (!token && (await verifyTeachAppCall(request))) {
    return { status: "teachapp_signed" };
  }
  return verifyTurnstileToken(token, remoteIp);
}
