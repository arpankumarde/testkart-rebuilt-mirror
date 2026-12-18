import { signupOriginNote, signupSourceLabel, type SignupChannel, type SignupOrigin } from "./signupOrigin";
import { signupDevice } from "./signupDevice";

const origin = (channel: SignupChannel, rest: Partial<SignupOrigin> = {}): SignupOrigin => ({
  channel,
  storedSource: null,
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  referrerHost: null,
  method: null,
  ...rest,
});

describe("signupSourceLabel", () => {
  it("names the site or app behind each channel", () => {
    expect(signupSourceLabel(origin("search", { referrerHost: "google.com" }))).toBe("Google search");
    expect(signupSourceLabel(origin("search", { referrerHost: "in.search.yahoo.com" }))).toBe("Yahoo search");
    expect(signupSourceLabel(origin("ai", { utmSource: "chatgpt.com" }))).toBe("ChatGPT");
    expect(signupSourceLabel(origin("ai", { referrerHost: "gemini.google.com" }))).toBe("Gemini");
    expect(signupSourceLabel(origin("ads", { utmSource: "ig", utmMedium: "paid" }))).toBe("Instagram ad");
    expect(signupSourceLabel(origin("ads", { utmSource: "fb", referrerHost: "m.facebook.com" }))).toBe("Facebook ad");
    expect(signupSourceLabel(origin("ads", { utmSource: "google", utmMedium: "cpc" }))).toBe("Google ad");
    expect(signupSourceLabel(origin("social", { referrerHost: "org.telegram.messenger" }))).toBe("Telegram");
    expect(signupSourceLabel(origin("social", { referrerHost: "t.co" }))).toBe("X");
    expect(signupSourceLabel(origin("share", { utmSource: "copy_link" }))).toBe("Copied link");
    expect(signupSourceLabel(origin("referral", { referrerHost: "exameguru.in" }))).toBe("exameguru.in");
    expect(signupSourceLabel(origin("email", { utmSource: "testkart_crm" }))).toBe("Testkart email");
  });

  it("shows stored sources by name and falls back to the raw value", () => {
    expect(signupSourceLabel(origin("imported", { storedSource: "odisha_jobs_teachapp" }))).toBe("Odisha Jobs TeachApp");
    expect(signupSourceLabel(origin("campaign", { storedSource: "diwali26" }))).toBe("diwali26");
    expect(signupSourceLabel(origin("campaign", { utmSource: "waplify" }))).toBe("waplify");
  });

  it("explains a missing source", () => {
    expect(signupOriginNote("unknown")).toContain("14-11-2026");
    expect(signupOriginNote("search")).toBeNull();
  });
});

describe("signupDevice", () => {
  const read = (headers: Record<string, string>) => signupDevice(new Request("https://example.test/", { headers }));

  it("tells the app from a browser by its User-Agent", () => {
    expect(read({ "user-agent": "okhttp/4.12.0" }).client).toBe("android_app");
    const web = read({
      "user-agent": "Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    });
    expect(web.client).toBe("web");
    expect(web.deviceType).toBe("mobile");
    expect(web.device).toBe("Samsung SM-A146B, Android 14, Chrome 131");
    expect(web.storeId).toBeNull();
  });

  it("counts the app's Google sign-in as the app although it ends in a browser", () => {
    const android = "Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
    const info = signupDevice(new Request("https://example.test/", { headers: { "user-agent": android } }), true);
    expect(info.client).toBe("android_app");
    expect(info.device).toBe("Samsung SM-A146B, Android 14");
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
    expect(signupDevice(new Request("https://example.test/", { headers: { "user-agent": iphone } }), true).client).toBe("ios_app");
  });
});