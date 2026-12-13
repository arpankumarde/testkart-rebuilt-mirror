import { createHmac } from "crypto";
import { teachAppSigningInput, verifyTeachAppCall, verifiedTeachAppCall } from "./teachAppSignature";
import { getTrustedClientIp } from "./trustedClientIp";
import { checkOtpSendTurnstile } from "./otpSendTurnstile";
import { getOrderClientInfo } from "./orderClientInfo";

const SECRET = "a".repeat(64);
const OLD_SECRET = "b".repeat(64);
const NOW = 1_800_000_000;
const BODY = JSON.stringify({ json: { mobileNumber: "9876543210" } });
const ROUTE = "auth/mobile-login/send-otp";
const PHONE_UA =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";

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
      "x-teachapp-client-user-agent": PHONE_UA,
      "x-teachapp-client-context": encodeURIComponent(JSON.stringify({ s: "1080x2400", tp: 5, m: "SM-A546E", pv: "16.0.0" })),
      "user-agent": "node",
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

  it("records the student's address and device on a store order, not the server's", async () => {
    const request = signed();
    await verifyTeachAppCall(request, NOW);
    const info = getOrderClientInfo(request);
    expect(info.clientIp).toBe("122.161.53.65");
    expect(info.clientUserAgent).toBe(PHONE_UA);
    expect(info.clientSource).toBe("web");
    expect(info.clientDeviceType).toBe("mobile");
    expect(info.clientOs).toBe("Android 16");
    expect(info.clientBrowser).toBe("Chrome 143");
    expect(info.clientDeviceBrand).toBe("Samsung");
    expect(info.clientDeviceModel).toBe("SM-A546E");
    expect(info.clientScreen).toBe("1080x2400");
  });

  it("ignores the store's device headers on an unverified call", async () => {
    const request = signed({ secret: "c".repeat(64) });
    await verifyTeachAppCall(request, NOW);
    const info = getOrderClientInfo(request);
    expect(info.clientIp).toBe("3.90.1.2");
    expect(info.clientUserAgent).not.toBe(PHONE_UA);
    expect(info.clientDeviceModel).toBeNull();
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
