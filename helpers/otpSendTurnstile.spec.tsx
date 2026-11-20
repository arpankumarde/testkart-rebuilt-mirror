import { checkOtpSendTurnstile } from "./otpSendTurnstile";

const request = (headers: Record<string, string> = {}) =>
  new Request("https://example.test/_api/auth/mobile-login/send-otp", { method: "POST", headers });

const siteverify = (success: boolean) =>
  spyOn(globalThis, "fetch").and.resolveTo(
    new Response(JSON.stringify({ success }), { status: 200 })
  );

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

  it("verifies a token as before when no header is sent (older app builds, web)", async () => {
    const fetchSpy = siteverify(true);
    const result = await checkOtpSendTurnstile(request(), "tok");
    expect(result.status).toBe("valid");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("verifies a token even when the app header is present", async () => {
    siteverify(false);
    const result = await checkOtpSendTurnstile(request({ "X-Testkart-Client": "app" }), "bad");
    expect(result.status).toBe("invalid");
  });
});
