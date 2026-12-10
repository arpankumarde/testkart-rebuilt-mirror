import { createHmac } from "crypto";
import { teachAppSigningInput, verifyTeachAppCall, verifiedTeachAppCall } from "./teachAppSignature";
import { getTrustedClientIp } from "./trustedClientIp";
import { checkOtpSendTurnstile } from "./otpSendTurnstile";

const SECRET = "a".repeat(64);
const OLD_SECRET = "b".repeat(64);
const NOW = 1_800_000_000;
const BODY = JSON.stringify({ json: { mobileNumber: "9876543210" } });
const ROUTE = "auth/mobile-login/send-otp";

type Overrides = Partial<{ secret: string; timestamp: number; ip: string; store: string; body: string; route: string; url: string }>;

function signed(o: Overrides = {}) {
  const timestamp = String(o.timestamp ?? NOW);
  const ip = o.ip ?? "122.161.53.65";
  const store = o.store ?? "1";
  const body = o.body ?? BODY;
  const signature = createHmac("sha256", o.secret ?? SECRET)
    .update(teachAppSigningInput({ timestamp, method: "POST", route: o.route ?? ROUTE, store, clientIp: ip, body: BODY }))
    .digest("hex");
  return new Request(o.url ?? `https://testkart.in/_api/${ROUTE}`, {
    method: "POST",
    body,
    headers: {
      "x-teachapp-timestamp": timestamp,
      "x-teachapp-store": store,
      "x-teachapp-client-ip": ip,
      "x-teachapp-signature": signature,
      "x-floot-client-ip": "3.90.1.2",
    },
  });
}

describe("verifyTeachAppCall", () => {
  beforeEach(() => {
    const env = process.env as Record<string, string | undefined>;
    env.TEACHAPP_SHARED_SECRET = SECRET;
    env.TEACHAPP_SHARED_SECRET_PREVIOUS = OLD_SECRET;
  });

  it("accepts a valid signature and hands the student address to the IP checks", async () => {
    const request = signed();
    expect(getTrustedClientIp(request)).toBe("3.90.1.2");
    expect(await verifyTeachAppCall(request, NOW)).toEqual({ storeId: 1, clientIp: "122.161.53.65" });
    expect(getTrustedClientIp(request)).toBe("122.161.53.65");
    expect(await request.text()).toBe(BODY);
  });

  it("accepts the route with or without the /_api prefix", async () => {
    expect(await verifyTeachAppCall(signed({ url: `https://x.test/${ROUTE}` }), NOW)).not.toBeNull();
  });

  it("accepts the previous secret during a rotation", async () => {
    expect(await verifyTeachAppCall(signed({ secret: OLD_SECRET }), NOW)).not.toBeNull();
  });

  it("refuses a wrong secret, an old timestamp, a changed body, another route or a bad IP", async () => {
    expect(await verifyTeachAppCall(signed({ secret: "c".repeat(64) }), NOW)).toBeNull();
    expect(await verifyTeachAppCall(signed({ timestamp: NOW - 301 }), NOW)).toBeNull();
    expect(await verifyTeachAppCall(signed({ body: BODY.replace("9876", "9999") }), NOW)).toBeNull();
    expect(await verifyTeachAppCall(signed({ url: "https://testkart.in/_api/auth/email-login/send-otp" }), NOW)).toBeNull();
    expect(await verifyTeachAppCall(signed({ ip: "not-an-ip" }), NOW)).toBeNull();
  });

  it("does nothing when no secret is configured", async () => {
    const env = process.env as Record<string, string | undefined>;
    delete env.TEACHAPP_SHARED_SECRET;
    delete env.TEACHAPP_SHARED_SECRET_PREVIOUS;
    const request = signed();
    expect(await verifyTeachAppCall(request, NOW)).toBeNull();
    expect(verifiedTeachAppCall(request)).toBeNull();
    expect(getTrustedClientIp(request)).toBe("3.90.1.2");
  });

  it("lets a signed OTP send skip Turnstile without calling Cloudflare", async () => {
    (process.env as Record<string, string | undefined>).TURNSTILE_SECRET_KEY = "test-secret";
    const fetchSpy = spyOn(globalThis, "fetch");
    const request = signed({ timestamp: Math.floor(Date.now() / 1000) });
    expect((await checkOtpSendTurnstile(request, undefined)).status).toBe("teachapp_signed");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
