import { checkOtpSendTurnstile, PRECLEARED_HEADER, isTorRequest } from "./otpSendTurnstile";

const request = (headers: Record<string, string> = {}) =>
  new Request("https://example.test/_api/auth/mobile-login/send-otp", { method: "POST", headers });

const siteverify = (success: boolean, hostname: string | null = "testkart.in") =>
  spyOn(globalThis, "fetch").and.resolveTo(
    new Response(JSON.stringify(hostname ? { success, hostname } : { success }), { status: 200 })
  );

const CLEARED = { [PRECLEARED_HEADER]: "1" };
// 172.64.0.1 is inside Cloudflare's published ranges (helpers/trustedClientIp).
const VIA_CLOUDFLARE = { "x-floot-client-ip": "172.64.0.1", "cf-connecting-ip": "185.220.101.46" };

describe("checkOtpSendTurnstile", () => {
  beforeEach(() => {
    (process.env as Record<string, string | undefined>).TURNSTILE_SECRET_KEY = "test-secret";
  });

  it("lets the app header through without a token and without calling Cloudflare", async () => {
    const fetchSpy = siteverify(false);
    const result = await checkOtpSendTurnstile(request({ "X-Testkart-Client": "app" }), undefined);
    expect(result.status).toBe("app_exempt");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("gives the app header no pass where allowAppHeader is false (emailed codes)", async () => {
    const fetchSpy = siteverify(true);
    const result = await checkOtpSendTurnstile(request({ "X-Testkart-Client": "app" }), undefined, null, {
      allowAppHeader: false,
    });
    expect(result).toEqual({ status: "invalid", reason: "missing" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("still refuses a tokenless request without the header (web, scripts)", async () => {
    siteverify(true);
    const result = await checkOtpSendTurnstile(request(), undefined);
    expect(result).toEqual({ status: "invalid", reason: "missing" });
  });

  it("ignores any other header value", async () => {
    siteverify(true);
    const result = await checkOtpSendTurnstile(request({ "X-Testkart-Client": "web" }), undefined);
    expect(result.status).toBe("invalid");
  });

  it("verifies a token from the web (pre-clearance header) as valid", async () => {
    const fetchSpy = siteverify(true);
    const result = await checkOtpSendTurnstile(request(CLEARED), "tok");
    expect(result.status).toBe("valid");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("marks a good token without the pre-clearance header as valid_unbound (older app builds, scripts)", async () => {
    siteverify(true);
    const result = await checkOtpSendTurnstile(request(), "tok");
    expect(result.status).toBe("valid_unbound");
  });

  it("verifies a token even when the app header is present", async () => {
    siteverify(false);
    const result = await checkOtpSendTurnstile(request({ "X-Testkart-Client": "app" }), "bad");
    expect(result.status).toBe("invalid");
  });

  it("strict mode (a send that can create an account) gives the app header no pass", async () => {
    const fetchSpy = siteverify(true);
    const result = await checkOtpSendTurnstile(request({ "X-Testkart-Client": "app" }), undefined, null, {
      strict: true,
      allowTeachApp: true,
    });
    expect(result).toEqual({ status: "invalid", reason: "missing" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("strict mode refuses a good token sent without the pre-clearance header, before calling Cloudflare", async () => {
    const fetchSpy = siteverify(true);
    const result = await checkOtpSendTurnstile(request(), "tok", null, { strict: true });
    expect(result).toEqual({ status: "invalid", reason: "rejected" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("strict mode refuses a send from a Tor exit", async () => {
    const fetchSpy = siteverify(true);
    const result = await checkOtpSendTurnstile(
      request({ ...CLEARED, ...VIA_CLOUDFLARE, "cf-ipcountry": "T1" }),
      "tok",
      null,
      { strict: true }
    );
    expect(result).toEqual({ status: "invalid", reason: "rejected" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("trusts a T1 country header only when it came through Cloudflare", () => {
    expect(isTorRequest(request({ "x-floot-client-ip": "8.8.8.8", "cf-ipcountry": "T1" }))).toBeFalse();
    expect(isTorRequest(request({ ...VIA_CLOUDFLARE, "cf-ipcountry": "T1" }))).toBeTrue();
    expect(isTorRequest(request({ ...VIA_CLOUDFLARE, "cf-ipcountry": "IN" }))).toBeFalse();
  });

  it("refuses a token solved on a host the widget is not served from (localhost)", async () => {
    siteverify(true, "localhost");
    const result = await checkOtpSendTurnstile(request(CLEARED), "tok");
    expect(result.status).toBe("invalid");
  });

  it("refuses a success with no hostname at all", async () => {
    siteverify(true, null);
    const result = await checkOtpSendTurnstile(request(CLEARED), "tok", null, { strict: true });
    expect(result.status).toBe("invalid");
  });

  it("accepts a token solved on testkart.in with the pre-clearance header", async () => {
    siteverify(true, "testkart.in");
    const result = await checkOtpSendTurnstile(request(CLEARED), "tok", null, { strict: true });
    expect(result.status).toBe("valid");
  });
});
