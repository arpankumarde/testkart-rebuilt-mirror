import { createHash } from "crypto";
import {
  CompactEncrypt,
  compactDecrypt,
  createRemoteJWKSet,
  EncryptJWT,
  importPKCS8,
  jwtDecrypt,
  jwtVerify,
  SignJWT,
  type JWTVerifyGetKey,
} from "jose";

/**
 * Sign in with Apple for the iPhone app. The app gets an identity token from iOS; this file checks it
 * against Apple's keys, swaps the authorization code for a refresh token (kept only so closing the
 * account can revoke Apple's access) and seals the short-lived ticket used while the student says
 * whether they already have an account. The database side is in helpers/appleAccount.
 */

export const APPLE_CLIENT_ID = "com.testkart.mocktest.courses.studynotes";
const APPLE_TEAM_ID = "KBYF22MNWQ";
const APPLE_ISSUER = "https://appleid.apple.com";
const TICKET_PURPOSE = "apple_ticket";
const REQUEST_TIMEOUT_MS = 8000;

const appleKeys = createRemoteJWKSet(new URL(`${APPLE_ISSUER}/auth/keys`));

export type AppleIdentity = {
  appleUserId: string;
  /** Only an address Apple says is verified; it may be a private relay address. */
  email: string | null;
  isPrivateEmail: boolean;
  refreshToken: string | null;
};

export type AppleTicket = AppleIdentity & { fullName: string | null };

export class AppleSignInError extends Error {
  constructor(message = "Apple sign-in could not be confirmed. Please try again.") {
    super(message);
    this.name = "AppleSignInError";
  }
}

const isTrue = (claim: unknown) => claim === true || claim === "true";

/** rawNonce is the value the app made; Apple was given its SHA-256, so the token carries the hash. */
export async function verifyAppleIdentityToken(
  identityToken: string,
  rawNonce: string,
  keys: JWTVerifyGetKey = appleKeys
): Promise<Omit<AppleIdentity, "refreshToken">> {
  let payload;
  try {
    ({ payload } = await jwtVerify(identityToken, keys, {
      issuer: APPLE_ISSUER,
      audience: APPLE_CLIENT_ID,
      algorithms: ["RS256"],
    }));
  } catch (error) {
    console.error("Apple identity token rejected:", error instanceof Error ? error.message : error);
    throw new AppleSignInError();
  }
  const expectedNonce = createHash("sha256").update(rawNonce).digest("hex");
  if (!payload.sub || payload.nonce !== expectedNonce) {
    console.error("Apple identity token rejected: nonce or subject does not match");
    throw new AppleSignInError();
  }
  const email =
    typeof payload.email === "string" && isTrue(payload.email_verified) ? payload.email.trim().toLowerCase() : null;
  return { appleUserId: payload.sub, email, isPrivateEmail: isTrue(payload.is_private_email) };
}

/* -------------------------------------------------------- Apple's REST API --- */

/** A .p8 key pasted into a one-line field loses its line breaks, so the PEM is rebuilt. */
export function normalizeApplePrivateKey(value: string): string {
  const body = value
    .replace(/\\n/g, "")
    .replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  return `-----BEGIN PRIVATE KEY-----\n${body.match(/.{1,64}/g)?.join("\n") ?? ""}\n-----END PRIVATE KEY-----`;
}

/** Null until the Apple key is connected to the project. Sign-in works without it; revoking does not. */
async function appleClientSecret(): Promise<string | null> {
  // Read untyped: the typed process.env only lists credentials that are already connected.
  const env = process.env as unknown as Record<string, string | undefined>;
  const keyId = env.APPLE_SIGN_IN_KEY_ID?.trim();
  const privateKey = env.APPLE_SIGN_IN_PRIVATE_KEY;
  if (!keyId || !privateKey) return null;
  return new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: keyId })
    .setIssuer(APPLE_TEAM_ID)
    .setSubject(APPLE_CLIENT_ID)
    .setAudience(APPLE_ISSUER)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(await importPKCS8(normalizeApplePrivateKey(privateKey), "ES256"));
}

async function postToApple(path: string, params: Record<string, string>): Promise<Response | null> {
  const clientSecret = await appleClientSecret();
  if (!clientSecret) {
    console.warn(`Apple ${path} skipped: APPLE_SIGN_IN_KEY_ID or APPLE_SIGN_IN_PRIVATE_KEY is not set`);
    return null;
  }
  return fetch(`${APPLE_ISSUER}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: APPLE_CLIENT_ID, client_secret: clientSecret, ...params }).toString(),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

/** Best effort: a sign-in never fails because the refresh token could not be fetched. */
export async function exchangeAppleCode(authorizationCode: string | null | undefined): Promise<string | null> {
  if (!authorizationCode) return null;
  try {
    const response = await postToApple("/auth/token", { grant_type: "authorization_code", code: authorizationCode });
    if (!response) return null;
    const body = (await response.json()) as { refresh_token?: unknown; error?: unknown };
    if (!response.ok || typeof body.refresh_token !== "string") {
      console.error("Apple code exchange failed:", response.status, body.error);
      return null;
    }
    return body.refresh_token;
  } catch (error) {
    console.error("Apple code exchange failed:", error);
    return null;
  }
}

/** Ends Testkart's access to the student's Apple ID. Never throws. */
export async function revokeAppleAccess(encryptedRefreshToken: string): Promise<boolean> {
  try {
    const response = await postToApple("/auth/revoke", {
      token: await decryptAppleRefreshToken(encryptedRefreshToken),
      token_type_hint: "refresh_token",
    });
    if (!response) return false;
    if (!response.ok) console.error("Apple revoke failed:", response.status);
    return response.ok;
  } catch (error) {
    console.error("Apple revoke failed:", error);
    return false;
  }
}

/* ------------------------------------------------------------- encryption --- */

function secretKey(purpose: string): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET environment variable is not set");
  return new Uint8Array(createHash("sha256").update(`${purpose}:${secret}`).digest());
}

export async function encryptAppleRefreshToken(refreshToken: string): Promise<string> {
  return new CompactEncrypt(new TextEncoder().encode(refreshToken))
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .encrypt(secretKey("apple_refresh_token"));
}

export async function decryptAppleRefreshToken(encrypted: string): Promise<string> {
  const { plaintext } = await compactDecrypt(encrypted, secretKey("apple_refresh_token"));
  return new TextDecoder().decode(plaintext);
}

/** Proof of a checked Apple sign-in that matched no account yet. */
export async function createAppleTicket(ticket: AppleTicket, expiresIn = "30m"): Promise<string> {
  return new EncryptJWT({ purpose: TICKET_PURPOSE, ...ticket })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .encrypt(secretKey(TICKET_PURPOSE));
}

/** Null when the ticket is invalid or expired. */
export async function readAppleTicket(token: string): Promise<AppleTicket | null> {
  try {
    const { payload } = await jwtDecrypt(token, secretKey(TICKET_PURPOSE));
    if (payload.purpose !== TICKET_PURPOSE || typeof payload.appleUserId !== "string") return null;
    const text = (value: unknown) => (typeof value === "string" ? value : null);
    return {
      appleUserId: payload.appleUserId,
      email: text(payload.email),
      isPrivateEmail: payload.isPrivateEmail === true,
      refreshToken: text(payload.refreshToken),
      fullName: text(payload.fullName),
    };
  } catch {
    return null;
  }
}
