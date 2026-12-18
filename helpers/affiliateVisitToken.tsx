import superjson from "superjson";
import { APP_CLIENT_HEADER } from "./otpSendTurnstile";

/**
 * How a referral visit token travels. Browsers keep it in the tk_aff_visit cookie. The mobile app
 * claims affiliate links itself, has no such cookie, and sends the token in this header instead.
 * Both are only a claim: helpers/affiliateOrderVisit checks the token before it is stored on an order.
 */
export const AFFILIATE_VISIT_HEADER = "x-affiliate-visit";

const TOKEN_RE = /^[A-Za-z0-9_-]{24,64}$/;
const COOKIE_RE = /(?:^|;\s*)tk_aff_visit=([A-Za-z0-9_-]{24,64})(?:;|$)/;
const COOKIE_ATTRIBUTES = "HttpOnly; Secure; SameSite=Lax";

export function readAffiliateVisitToken(request: Request): string | undefined {
  const sent = request.headers.get(AFFILIATE_VISIT_HEADER)?.trim();
  if (sent && TOKEN_RE.test(sent)) return sent;
  return COOKIE_RE.exec(request.headers.get("cookie") || "")?.[1];
}

/**
 * Answers an opened affiliate link: a redirect with the cookie for browsers, JSON for the app.
 * token: a string to keep, null to forget any earlier one, undefined to leave it as it is.
 */
export function affiliateVisitResponse(request: Request, path: string, token: string | null | undefined): Response {
  const headers: Record<string, string> = { "Cache-Control": "private, no-store" };
  if (request.headers.get(APP_CLIENT_HEADER) === "app") {
    headers["Content-Type"] = "application/json";
    return new Response(superjson.stringify(token === undefined ? { path } : { path, token }), { headers });
  }
  headers.Location = path;
  if (token !== undefined) {
    headers["Set-Cookie"] = `tk_aff_visit=${token ?? ""}; Path=/; Max-Age=${token ? 2592000 : 0}; ${COOKIE_ATTRIBUTES}`;
  }
  return new Response(null, { status: 302, headers });
}
