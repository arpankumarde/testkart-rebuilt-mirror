import { createHash } from "crypto";
import { createLocalJWKSet, exportJWK, exportPKCS8, generateKeyPair, importPKCS8, SignJWT, type JWTVerifyGetKey } from "jose";
import {
  APPLE_CLIENT_ID,
  AppleSignInError,
  createAppleTicket,
  decryptAppleRefreshToken,
  encryptAppleRefreshToken,
  exchangeAppleCode,
  normalizeApplePrivateKey,
  readAppleTicket,
  verifyAppleIdentityToken,
} from "./appleAuth";

const NONCE = "a-long-enough-raw-nonce";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

type SigningKey = Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];

describe("Sign in with Apple", () => {
  let privateKey: SigningKey;
  let otherKey: SigningKey;
  let keys: JWTVerifyGetKey;

  beforeAll(async () => {
    const pair = await generateKeyPair("RS256", { extractable: true });
    privateKey = pair.privateKey;
    otherKey = (await generateKeyPair("RS256", { extractable: true })).privateKey;
    keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "RS256" }] });
  });

  beforeEach(() => {
    process.env.JWT_SECRET = "test-secret";
  });

  type TokenOptions = {
    claims?: Record<string, unknown>;
    issuer?: string;
    audience?: string;
    expires?: number;
    key?: SigningKey;
  };

  const token = ({ claims, issuer, audience, expires, key }: TokenOptions = {}) =>
    new SignJWT({
      nonce: hash(NONCE),
      email: "Abc123@privaterelay.appleid.com",
      email_verified: "true",
      is_private_email: "true",
      ...claims,
    })
      .setProtectedHeader({ alg: "RS256", kid: "k1" })
      .setSubject("001.apple.user")
      .setIssuer(issuer ?? "https://appleid.apple.com")
      .setAudience(audience ?? APPLE_CLIENT_ID)
      .setIssuedAt()
      .setExpirationTime(expires ?? Math.floor(Date.now() / 1000) + 600)
      .sign(key ?? privateKey);

  const rejected = async (identityToken: string, nonce = NONCE) => {
    spyOn(console, "error");
    await expectAsync(verifyAppleIdentityToken(identityToken, nonce, keys)).toBeRejectedWithError(AppleSignInError);
  };

  it("accepts a token for this app and reads a hidden email", async () => {
    expect(await verifyAppleIdentityToken(await token(), NONCE, keys)).toEqual({
      appleUserId: "001.apple.user",
      email: "abc123@privaterelay.appleid.com",
      isPrivateEmail: true,
    });
  });

  it("ignores an email Apple has not verified", async () => {
    const identity = await verifyAppleIdentityToken(await token({ claims: { email_verified: false } }), NONCE, keys);
    expect(identity.email).toBeNull();
  });

  it("rejects a token for another app", async () => rejected(await token({ audience: "com.other.app" })));
  it("rejects a token from another issuer", async () => rejected(await token({ issuer: "https://evil.example" })));
  it("rejects an expired token", async () => rejected(await token({ expires: Math.floor(Date.now() / 1000) - 60 })));
  it("rejects a token signed by another key", async () => rejected(await token({ key: otherKey })));
  it("rejects a token made for another nonce", async () => rejected(await token(), "some-other-raw-nonce"));
  it("rejects a token that carries the raw nonce", async () => rejected(await token({ claims: { nonce: NONCE } })));

  it("reads back its own ticket and nothing else", async () => {
    const ticket = {
      appleUserId: "001.apple.user",
      email: "abc@privaterelay.appleid.com",
      isPrivateEmail: true,
      refreshToken: "refresh",
      fullName: "Riya Sharma",
    };
    const sealed = await createAppleTicket(ticket);
    expect(await readAppleTicket(sealed)).toEqual(ticket);
    expect(await readAppleTicket("not-a-ticket")).toBeNull();
    expect(await readAppleTicket(await createAppleTicket(ticket, "-1m"))).toBeNull();
    process.env.JWT_SECRET = "another-secret";
    expect(await readAppleTicket(sealed)).toBeNull();
  });

  it("stores the refresh token encrypted", async () => {
    const encrypted = await encryptAppleRefreshToken("r.secret");
    expect(encrypted).not.toContain("r.secret");
    expect(await decryptAppleRefreshToken(encrypted)).toBe("r.secret");
  });

  it("repairs a private key pasted onto one line", async () => {
    const { privateKey: ecKey } = await generateKeyPair("ES256", { extractable: true });
    const pem = await exportPKCS8(ecKey);
    await expectAsync(importPKCS8(normalizeApplePrivateKey(pem.replace(/\n/g, " ")), "ES256")).toBeResolved();
    await expectAsync(importPKCS8(normalizeApplePrivateKey(pem.replace(/\n/g, "\\n")), "ES256")).toBeResolved();
    await expectAsync(importPKCS8(normalizeApplePrivateKey(pem), "ES256")).toBeResolved();
  });

  it("signs in without a refresh token while the Apple key is not connected", async () => {
    spyOn(console, "warn");
    const fetchSpy = spyOn(globalThis, "fetch");
    expect(await exchangeAppleCode("code")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
