/**
 * Server-side image loading for content that teachers write (question text, options, solutions),
 * used by the PDF builder. Image links in that content are caller-supplied, so they must never let
 * the server reach private networks, cloud metadata services or arbitrary sites.
 *
 * Rules, in order:
 * - data: URIs are decoded in place (never fetched), base64 only, within the size cap.
 * - Other links must be https on the default port, with no user name or password, on one of our own
 *   storage/CDN hosts (SAFE_IMAGE_HOSTS / SAFE_IMAGE_HOST_PATHS).
 * - The host must resolve only to public addresses (second guard, in case DNS for an allowed host is
 *   ever pointed somewhere internal).
 * - Redirects are not followed blindly: each hop is checked against the same rules, at most 3.
 * - The whole load has a timeout, the body is read as a stream and dropped past the size cap, and
 *   the bytes must really be a JPEG or PNG (the two types pdfmake can embed).
 *
 * The pure checks (no network, no server imports) are exported so specs can run them.
 */
import { R2_PUBLIC_URL } from "./_publicConfigs";
import { decodeBase64, isPublicIpAddress, sniffEditorImageType } from "./editorImageRules";

/** Hosts whose every path we serve ourselves. */
export const SAFE_IMAGE_HOSTS: ReadonlySet<string> = new Set([
  R2_PUBLIC_URL, // cdn.testkart.in: the R2 public bucket that editor and upload images are stored in
  "testkart.in", // our own site (/_cdn assets)
  "www.testkart.in",
]);

/** Shared hosts where only our own account's path prefix is ours. */
export const SAFE_IMAGE_HOST_PATHS: ReadonlyArray<{ host: string; pathPrefix: string }> = [
  { host: "ik.imagekit.io", pathPrefix: "/testkart/" }, // IMAGEKIT_URL_ENDPOINT
];

export const SAFE_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const SAFE_IMAGE_TIMEOUT_MS = 10_000;
export const SAFE_IMAGE_MAX_REDIRECTS = 3;

export type PdfImageContentType = "image/jpeg" | "image/png";

export type SafeImageResult =
  | { ok: true; contentType: PdfImageContentType; bytes: Uint8Array }
  | { ok: false; reason: string };

class ImageRefused extends Error {}

function isLiteralIp(host: string): boolean {
  return /^[0-9.]+$/.test(host) || host.includes(":");
}

/**
 * Why this link must not be fetched, or null if it may be. Checks scheme, port, credentials, literal
 * private IPs and the host allowlist. Does not do DNS.
 */
export function imageUrlRefusal(url: URL): string | null {
  if (url.protocol !== "https:") return "not https";
  if (url.port && url.port !== "443") return "non-standard port";
  if (url.username || url.password) return "credentials in link";
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (isLiteralIp(host)) {
    return isPublicIpAddress(host) ? "host not allowed" : "private or reserved address";
  }
  if (SAFE_IMAGE_HOSTS.has(host)) return null;
  const path = url.pathname;
  if (SAFE_IMAGE_HOST_PATHS.some((entry) => entry.host === host && path.startsWith(entry.pathPrefix))) {
    // Refuse encoded slashes and dot segments that could step out of the account prefix.
    if (/%2f|%5c|\/\.\.?(\/|$)/i.test(path)) return "host not allowed";
    return null;
  }
  return "host not allowed";
}

/** A short, token-free description of a link for logs: scheme and host only. */
export function describeImageSrcForLog(src: string): string {
  if (/^data:/i.test(src)) return "data URI";
  try {
    const url = new URL(src);
    return `${url.protocol}//${url.hostname}`;
  } catch {
    return "unparseable link";
  }
}

function asPdfImageType(bytes: Uint8Array): PdfImageContentType | null {
  const sniffed = sniffEditorImageType(bytes);
  return sniffed === "image/jpeg" || sniffed === "image/png" ? sniffed : null;
}

/** Decodes a base64 data: URI image without any network access. */
export function decodeImageDataUri(src: string, maxBytes = SAFE_IMAGE_MAX_BYTES): SafeImageResult {
  const match = /^data:([^;,]*)((?:;[^;,]*)*),(.*)$/is.exec(src.trim());
  if (!match) return { ok: false, reason: "malformed data URI" };
  const declared = match[1].trim().toLowerCase();
  if (!declared.startsWith("image/")) return { ok: false, reason: "data URI is not an image" };
  if (!/;base64/i.test(match[2])) return { ok: false, reason: "data URI is not base64" };
  const base64 = match[3].replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) return { ok: false, reason: "data URI is not valid base64" };
  if (Math.floor((base64.length * 3) / 4) > maxBytes) return { ok: false, reason: "image too large" };
  let bytes: Uint8Array;
  try {
    bytes = decodeBase64(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  } catch {
    return { ok: false, reason: "data URI could not be decoded" };
  }
  const contentType = asPdfImageType(bytes);
  if (!contentType) return { ok: false, reason: `unsupported image type (${declared})` };
  return { ok: true, contentType, bytes };
}

const DNS_OVER_HTTPS_URL = "https://cloudflare-dns.com/dns-query";

/**
 * Every A and AAAA address of a host. Uses the system resolver (what fetch itself will use) and falls
 * back to DNS over HTTPS only where node:dns is not available in the runtime.
 */
async function resolveAddresses(host: string, signal: AbortSignal): Promise<string[]> {
  let dns: typeof import("node:dns") | null = null;
  try {
    dns = await import("node:dns");
  } catch {
    dns = null;
  }
  if (dns?.promises?.lookup) {
    const answers = await dns.promises.lookup(host, { all: true, verbatim: true });
    return answers.map((answer) => answer.address);
  }
  const lookups = await Promise.all(
    ["A", "AAAA"].map(async (type) => {
      const response = await fetch(`${DNS_OVER_HTTPS_URL}?name=${encodeURIComponent(host)}&type=${type}`, {
        headers: { accept: "application/dns-json" },
        signal,
      });
      if (!response.ok) throw new Error("DNS lookup failed");
      const body = (await response.json()) as { Answer?: Array<{ type: number; data: string }> };
      return (body.Answer ?? []).filter((answer) => answer.type === 1 || answer.type === 28).map((answer) => answer.data);
    })
  );
  return lookups.flat();
}

async function assertResolvesPublic(hostname: string, signal: AbortSignal): Promise<void> {
  const host = hostname.replace(/^\[|\]$/g, "");
  if (isLiteralIp(host)) {
    if (!isPublicIpAddress(host)) throw new ImageRefused("private or reserved address");
    return;
  }
  let addresses: string[];
  try {
    addresses = await resolveAddresses(host, signal);
  } catch {
    throw new ImageRefused("host did not resolve");
  }
  if (addresses.length === 0) throw new ImageRefused("host did not resolve");
  if (!addresses.every(isPublicIpAddress)) throw new ImageRefused("host resolves to a private or reserved address");
}

async function readCapped(response: Response, maxBytes: number): Promise<Uint8Array> {
  const declaredLength = Number(response.headers.get("content-length") || "0");
  if (declaredLength > maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    throw new ImageRefused("image too large");
  }
  if (!response.body) return new Uint8Array(0);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new ImageRefused("image too large");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * Loads an image from content for the PDF builder. Never throws: returns ok false with a short reason
 * (no URL in it) when the image is refused or cannot be loaded.
 */
export async function safeFetchImage(
  src: string,
  options: { maxBytes?: number; timeoutMs?: number } = {}
): Promise<SafeImageResult> {
  const maxBytes = options.maxBytes ?? SAFE_IMAGE_MAX_BYTES;
  const timeoutMs = options.timeoutMs ?? SAFE_IMAGE_TIMEOUT_MS;

  if (/^\s*data:/i.test(src)) return decodeImageDataUri(src, maxBytes);

  let url: URL;
  try {
    url = new URL(src.trim());
  } catch {
    return { ok: false, reason: "not an absolute link" };
  }

  const signal = AbortSignal.timeout(timeoutMs);
  try {
    for (let hop = 0; hop <= SAFE_IMAGE_MAX_REDIRECTS; hop++) {
      const refusal = imageUrlRefusal(url);
      if (refusal) throw new ImageRefused(hop === 0 ? refusal : `redirect target refused: ${refusal}`);
      await assertResolvesPublic(url.hostname, signal);

      const response = await fetch(url, {
        redirect: "manual",
        signal,
        headers: { accept: "image/png,image/jpeg;q=0.9,*/*;q=0.1" },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel().catch(() => undefined);
        if (!location) throw new ImageRefused(`HTTP ${response.status} without a location`);
        url = new URL(location, url);
        continue;
      }
      if (response.type === "opaqueredirect" || response.status === 0) {
        throw new ImageRefused("redirect could not be checked");
      }
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        throw new ImageRefused(`HTTP ${response.status}`);
      }

      const declaredType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (declaredType && !declaredType.startsWith("image/") && declaredType !== "application/octet-stream") {
        await response.body?.cancel().catch(() => undefined);
        throw new ImageRefused(`not an image (${declaredType})`);
      }

      const bytes = await readCapped(response, maxBytes);
      const contentType = asPdfImageType(bytes);
      if (!contentType) throw new ImageRefused(`unsupported image type (${declaredType || "unknown"})`);
      return { ok: true, contentType, bytes };
    }
    throw new ImageRefused("too many redirects");
  } catch (error) {
    if (error instanceof ImageRefused) return { ok: false, reason: error.message };
    if (signal.aborted) return { ok: false, reason: "timed out" };
    return { ok: false, reason: "could not be reached" };
  }
}
