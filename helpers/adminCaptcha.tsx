import superjson from "superjson";
import { verifyTurnstileToken } from "./verifyTurnstileToken";
import { getTrustedClientIp } from "./trustedClientIp";

const refuse = (error: string, status: number) =>
  new Response(superjson.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json" },
  });

/**
 * Turnstile gate for the signed-out admin forms (sign in and password reset request).
 * Returns a refusal Response, or null when Cloudflare accepted the token. Fails closed:
 * a missing TURNSTILE_SECRET_KEY refuses rather than skipping the check.
 */
export async function checkAdminCaptcha(
  token: string | undefined,
  request: Request
): Promise<Response | null> {
  if (!token) return refuse("Complete the security check and try again.", 400);

  const result = await verifyTurnstileToken(token, getTrustedClientIp(request));
  if (result.status === "valid") return null;
  if (result.status === "not_configured") {
    return refuse("The security check is unavailable right now. Try again later.", 503);
  }

  switch (result.reason) {
    case "expired_or_reused":
      return refuse("Your security check expired. Try again.", 403);
    case "unreachable":
      return refuse("We could not reach the security check service. Try again in a moment.", 503);
    case "missing":
      return refuse("Complete the security check and try again.", 400);
    default:
      return refuse("The security check failed. Try again.", 403);
  }
}
