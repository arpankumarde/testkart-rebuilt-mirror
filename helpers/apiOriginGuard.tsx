/**
 * Refuses /_api calls that skip Cloudflare. Called from endpoints/_middleware for every endpoint.
 *
 * testkart.in sits behind Cloudflare, whose WAF and IP blocks protect the API. Two ways reach the
 * app without passing through it, both checked on the live app on 2026-12-19:
 *   1. Floot's own address for the app, testkart.floot.app, which answers every /_api route.
 *   2. Floot's CDN contacted directly with a "Host: testkart.in" header, which the app sees as an
 *      ordinary testkart.in request.
 * The Host header shows the first. For the second, x-floot-client-ip is the address that actually
 * connected to Floot's edge (set there, a caller cannot forge it): for real testkart.in traffic it is
 * always a Cloudflare server, so a testkart.in request from anywhere else is refused.
 *
 * Everything Testkart hands out (PayU and Cashfree callbacks, webhooks, the MCP connector URLs,
 * OAuth redirects, email and WhatsApp links) uses https://testkart.in, so nothing legitimate calls
 * testkart.floot.app. Any other host, such as the Floot preview (*.sandbox.floot.app), is not
 * touched. Pages are not covered (middleware runs for endpoints only); scheduled jobs and queued
 * tasks do not pass through it.
 */

import { isCloudflareIp, normalizeIp } from "./trustedClientIp";

const FLOOT_HOST = "testkart.floot.app";
const LIVE_HOSTS = new Set(["testkart.in", "www.testkart.in"]);

function requestHost(request: Request): string {
  let host = request.headers.get("host") ?? "";
  if (!host) {
    try {
      host = new URL(request.url).host;
    } catch {
      host = "";
    }
  }
  // Lower case, no port, no trailing dot: "TestKart.Floot.App.:443" is the same host.
  return host.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

function edgeAddress(request: Request): string | null {
  const direct = normalizeIp(request.headers.get("x-floot-client-ip"));
  if (direct) return direct;
  const viewer = request.headers.get("cloudfront-viewer-address")?.trim() ?? "";
  if (!viewer) return null;
  const bracketed = viewer.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (bracketed) return normalizeIp(bracketed[1]);
  const lastColon = viewer.lastIndexOf(":");
  return normalizeIp(lastColon === -1 ? viewer : viewer.slice(0, lastColon));
}

function refuse(reason: string, host: string, edge: string | null, route: string): Response {
  console.warn(`[origin-guard] refused ${reason} host=${host || "-"} edge=${edge ?? "-"} route=${route}`);
  return new Response("Forbidden", {
    status: 403,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/** A 403 Response for a call that skipped Cloudflare, or null to let it through. */
export function apiOriginGuard(request: Request, route: string): Response | null {
  const host = requestHost(request);

  if (host === FLOOT_HOST) {
    return refuse("floot-host", host, edgeAddress(request), route);
  }

  if (LIVE_HOSTS.has(host)) {
    const edge = edgeAddress(request);
    if (!edge) {
      // Floot's edge always sets this; log rather than break traffic if that ever changes.
      console.warn(`[origin-guard] no edge address host=${host} route=${route}`);
      return null;
    }
    if (!isCloudflareIp(edge)) {
      return refuse("not-via-cloudflare", host, edge, route);
    }
  }

  return null;
}
