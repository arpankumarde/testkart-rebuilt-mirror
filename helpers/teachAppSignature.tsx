import { createHash, createHmac, timingSafeEqual } from "crypto";
import { isIP } from "net";

/**
 * Calls from TeachApp's server (teacher stores on *.teachapp.in), signed with TEACHAPP_SHARED_SECRET.
 *
 * Every store call reaches Testkart from the one TeachApp server, so without this all stores would
 * share that server's IP-based limits, and the store's own hosts cannot use Testkart's Turnstile
 * widget. A valid signature vouches for the student's address, which then stands in for the
 * connecting address (helpers/trustedClientIp) and lets the OTP send skip Turnstile
 * (helpers/otpSendTurnstile). A call without a valid signature is treated exactly as before.
 *
 * The student's User-Agent and browser context travel in clientUserAgent and clientContext, because
 * the call's own User-Agent is the server's. They are outside the signature, being self-reported by
 * the browser anyway, and helpers/orderClientInfo reads them only on a verified call.
 *
 * The signature is an HMAC-SHA256, hex, over these lines joined by "\n": the unix timestamp in
 * seconds, the method, the route key with its query ("auth/email-login/send-otp", no "/_api/"),
 * the store id (or empty), the client IP and the SHA-256 hex of the raw body. TEACHAPP_SHARED_SECRET_PREVIOUS
 * is also accepted, so the secret can be rotated without downtime.
 */

export const TEACHAPP_HEADERS = {
  timestamp: "x-teachapp-timestamp",
  store: "x-teachapp-store",
  clientIp: "x-teachapp-client-ip",
  clientUserAgent: "x-teachapp-client-user-agent",
  clientContext: "x-teachapp-client-context",
  signature: "x-teachapp-signature",
} as const;

export type TeachAppCall = { storeId: number | null; clientIp: string };

const MAX_AGE_SECONDS = 300;
const checked = new WeakMap<Request, TeachAppCall | null>();

function secrets(): string[] {
  return [process.env.TEACHAPP_SHARED_SECRET, process.env.TEACHAPP_SHARED_SECRET_PREVIOUS].filter(
    (secret): secret is string => !!secret && secret.length >= 32
  );
}

export function teachAppRouteKey(url: URL): string {
  const route = url.pathname.replace(/^\/+/, "").replace(/^_api\//, "").replace(/\/+$/, "");
  return `${route}${url.search}`;
}

export function teachAppSigningInput(parts: {
  timestamp: string;
  method: string;
  route: string;
  store: string;
  clientIp: string;
  body: string;
}): string {
  const bodyHash = createHash("sha256").update(parts.body, "utf8").digest("hex");
  return [parts.timestamp, parts.method.toUpperCase(), parts.route, parts.store, parts.clientIp, bodyHash].join("\n");
}

async function check(request: Request, nowSeconds: number): Promise<TeachAppCall | null> {
  const headers = request.headers;
  const signature = headers.get(TEACHAPP_HEADERS.signature);
  if (!signature) return null;
  const keys = secrets();
  if (keys.length === 0 || !/^[0-9a-f]{64}$/i.test(signature)) return null;

  const timestamp = headers.get(TEACHAPP_HEADERS.timestamp) ?? "";
  if (!/^\d{1,12}$/.test(timestamp) || Math.abs(nowSeconds - Number(timestamp)) > MAX_AGE_SECONDS) return null;

  const clientIp = (headers.get(TEACHAPP_HEADERS.clientIp) ?? "").trim();
  if (!isIP(clientIp)) return null;

  const store = headers.get(TEACHAPP_HEADERS.store) ?? "";
  if (store !== "" && !/^\d{1,12}$/.test(store)) return null;

  let body = "";
  try {
    body = request.body ? await request.clone().text() : "";
  } catch {
    return null;
  }

  const input = teachAppSigningInput({
    timestamp,
    method: request.method,
    route: teachAppRouteKey(new URL(request.url)),
    store,
    clientIp,
    body,
  });
  const given = Buffer.from(signature, "hex");
  const valid = keys.some((key) => {
    const expected = createHmac("sha256", key).update(input, "utf8").digest();
    return expected.length === given.length && timingSafeEqual(expected, given);
  });
  return valid ? { storeId: store ? Number(store) : null, clientIp } : null;
}

/**
 * Checks the TeachApp signature once per request and remembers the answer. Call it before reading
 * the body or the client IP: helpers/trustedClientIp only sees a signed address after this ran.
 */
export async function verifyTeachAppCall(request: Request, nowSeconds = Math.floor(Date.now() / 1000)): Promise<TeachAppCall | null> {
  if (checked.has(request)) return checked.get(request) ?? null;
  const result = await check(request, nowSeconds);
  checked.set(request, result);
  return result;
}

/** The verified TeachApp call for this request, or null when it is unsigned or not yet verified. */
export function verifiedTeachAppCall(request: Request): TeachAppCall | null {
  return checked.get(request) ?? null;
}
