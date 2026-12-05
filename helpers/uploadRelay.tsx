import { createHmac } from "crypto";

/*
 * Fallback upload route through a Testkart domain instead of R2's own.
 *
 * Normally the browser PUTs files straight to {bucket}.{account}.r2.cloudflarestorage.com.
 * Some networks, VPNs and antivirus web filters break those requests. When UPLOAD_RELAY_URL
 * (for example https://upload.testkart.in) and UPLOAD_RELAY_SECRET are set, the upload
 * endpoints can hand out relay URLs on that host instead. The Cloudflare Worker behind it
 * (workers/upload-relay) checks the signature and writes the same bytes into the same bucket
 * through its R2 binding, so the file is served from cdn.testkart.in exactly like a direct
 * upload, and the browser never talks to an r2.cloudflarestorage.com address.
 *
 * Each URL is signed for one key, one part (or one whole file of an exact size) and one hour,
 * the same reach as the presigned R2 URLs it replaces.
 */

export type UploadRoute = "direct" | "relay";

const RELAY_URL_SECONDS = 3600;
// The Worker rebuilds this exact string from the query to check the signature.
const SIGNED_FIELDS = ["k", "u", "p", "ct", "len", "exp"] as const;
type SignedField = (typeof SIGNED_FIELDS)[number];

// Optional settings, so they are read loosely: the relay stays off until both are added as secrets.
const optionalEnv = process.env as Record<string, string | undefined>;

const relayConfig = () => {
  const base = optionalEnv.UPLOAD_RELAY_URL?.trim().replace(/\/+$/, "");
  const secret = optionalEnv.UPLOAD_RELAY_SECRET?.trim();
  return base && secret ? { base, secret } : null;
};

/** The relay is used only when the browser asks for it and both settings exist; otherwise uploads go direct. */
export const resolveUploadRoute = (requested?: UploadRoute): UploadRoute =>
  requested === "relay" && relayConfig() !== null ? "relay" : "direct";

function signedRelayUrl(fields: Partial<Record<SignedField, string>>): string {
  const config = relayConfig();
  if (!config) throw new Error("The upload relay is not configured.");
  const all: Partial<Record<SignedField, string>> = {
    ...fields,
    exp: String(Math.floor(Date.now() / 1000) + RELAY_URL_SECONDS),
  };
  const canonical = SIGNED_FIELDS.map((name) => `${name}=${all[name] ?? ""}`).join("\n");
  const sig = createHmac("sha256", config.secret).update(canonical).digest("hex");
  const query = new URLSearchParams();
  for (const name of SIGNED_FIELDS) {
    const value = all[name];
    if (value !== undefined) query.set(name, value);
  }
  query.set("sig", sig);
  return `${config.base}/put?${query.toString()}`;
}

/** A relay URL for a whole file sent in one PUT. The Worker stores it with this content type and size only. */
export const getRelayUploadUrl = (key: string, contentType: string, contentLength: number): string =>
  signedRelayUrl({ k: key, ct: contentType, len: String(contentLength) });

/** A relay URL for one part of a multipart upload created with createMultipartUpload. */
export const getRelayPartUrl = (key: string, uploadId: string, partNumber: number): string =>
  signedRelayUrl({ k: key, u: uploadId, p: String(partNumber) });
