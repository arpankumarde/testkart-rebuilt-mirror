const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const SITEVERIFY_TIMEOUT_MS = 8_000;

interface TurnstileVerifyResponse {
  success: boolean;
  "error-codes"?: string[];
  challenge_ts?: string;
  hostname?: string;
}

export type TurnstileCheckResult =
  | { status: "valid" }
  /**
   * reason: "missing" (no token sent), "expired_or_reused" (Cloudflare's
   * timeout-or-duplicate), "unreachable" (siteverify did not answer) or
   * "rejected" (any other refusal).
   */
  | { status: "invalid"; reason: "missing" | "expired_or_reused" | "unreachable" | "rejected" }
  // The secret key hasn't been configured yet (TURNSTILE_SECRET_KEY unset).
  // The OTP send endpoints skip enforcement on this; the content report,
  // contact, blog comment and admin sign-in endpoints refuse instead, since their check is mandatory.
  | { status: "not_configured" };

/**
 * Hosts a token may have been solved on (siteverify's "hostname"). The Turnstile widget's own domain
 * list in Cloudflare also has localhost, 127.0.0.1 and testkart.floot.app, so anyone could render the
 * widget with the public site key on a page of their own at localhost and collect valid tokens for a
 * script (19 Dec 2026). Only testkart.in (and its subdomains) and the Floot preview of this project
 * count here. Every other caller-facing page that shows the widget is on testkart.in.
 */
const TURNSTILE_PREVIEW_HOST = "0fa46dc5-6d3f-4c0c-a8c0-1b8c4a27f006.sandbox.floot.app";

export function isAllowedTurnstileHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  return (
    host === "testkart.in" ||
    host.endsWith(".testkart.in") ||
    host === TURNSTILE_PREVIEW_HOST ||
    host.endsWith(`.${TURNSTILE_PREVIEW_HOST}`)
  );
}

/**
 * Verifies a Cloudflare Turnstile token against Cloudflare's siteverify API.
 * Added to stop the SMS-OTP-pumping abuse (see helpers/otpRateLimit.tsx for
 * the earlier per-number/per-IP defense, which this supplements — that
 * defense alone couldn't stop an attacker spreading requests across
 * hundreds of distinct numbers/IPs).
 */
export async function verifyTurnstileToken(
  token: string | null | undefined,
  remoteIp?: string | null
): Promise<TurnstileCheckResult> {
  // Cast: the env var only appears in the generated process.env type once
  // the TURNSTILE_SECRET_KEY credential is connected via request_external_resource
  // (the matching public site key is CLOUDFLARE_TURNSTILE_SITE_KEY in the
  // generated helpers/_publicConfigs.tsx).
  const secretKey = (process.env as Record<string, string | undefined>).TURNSTILE_SECRET_KEY;
  if (!secretKey) {
    console.warn(
      "TURNSTILE_SECRET_KEY is not configured — skipping Turnstile verification. " +
        "Set it up via Cloudflare Turnstile to enable this anti-abuse check."
    );
    return { status: "not_configured" };
  }

  if (!token) {
    return { status: "invalid", reason: "missing" };
  }

  try {
    const formData = new URLSearchParams();
    formData.append("secret", secretKey);
    formData.append("response", token);
    if (remoteIp) {
      formData.append("remoteip", remoteIp);
    }

    // Bounded so a slow siteverify answers the caller with a clear 403 well
    // inside the web client's 20 s request timeout instead of hanging.
    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(SITEVERIFY_TIMEOUT_MS),
    });

    if (!response.ok) {
      console.error("Turnstile siteverify request failed with status", response.status);
      return { status: "invalid", reason: "unreachable" };
    }

    const result = (await response.json()) as TurnstileVerifyResponse;
    if (!result.success) {
      console.warn("Turnstile verification rejected:", result["error-codes"]);
      const reused = result["error-codes"]?.includes("timeout-or-duplicate");
      return { status: "invalid", reason: reused ? "expired_or_reused" : "rejected" };
    }

    // A success with no hostname is refused too (20 Dec 2026): only Cloudflare's test keys answer that way.
    if (!result.hostname || !isAllowedTurnstileHostname(result.hostname)) {
      console.warn(`Turnstile token solved on a host we don't serve the widget from: ${result.hostname ?? "(none)"}`);
      return { status: "invalid", reason: "rejected" };
    }

    return { status: "valid" };
  } catch (error) {
    console.error("Error verifying Turnstile token:", error);
    return { status: "invalid", reason: "unreachable" };
  }
}
