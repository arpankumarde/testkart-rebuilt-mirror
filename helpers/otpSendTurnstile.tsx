import { verifyTurnstileToken, type TurnstileCheckResult } from "./verifyTurnstileToken";

export const APP_CLIENT_HEADER = "x-testkart-client";

export type OtpSendTurnstileResult = TurnstileCheckResult | { status: "app_exempt" };

/**
 * The Turnstile check for the four OTP send endpoints (mobile and email, login and signup).
 *
 * The Expo app from 5.0.0 has no captcha: it sends `X-Testkart-Client: app` and no token, and is
 * let through on the per-number, per-IP and per-address OTP rate limits alone. The header can be
 * copied by any client, so those limits are the real defense for this path.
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
  return verifyTurnstileToken(token, remoteIp);
}
