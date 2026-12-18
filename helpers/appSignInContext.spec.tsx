import { addAppSignInContext, takeAppSignInContext } from "./appSignInContext";
import { isAppDeepLink } from "./isAppDeepLink";
import { readVisitorContext } from "./readVisitorContext";
import { signupDevice } from "./signupDevice";

const LINK = "testkart://callback";
const CALLBACK = "https://testkart.in/_api/auth/oauth_callback";
const INSTALL = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const now = () => Math.floor(Date.now() / 1000);

const appRequest = (touches: unknown, headers: Record<string, string> = {}) =>
  new Request("https://testkart.in/_api/auth/oauth_authorize", {
    headers: {
      "x-client-platform": "android",
      "x-client-install-id": INSTALL,
      "x-client-device": "phone",
      "x-client-os": "Android 14",
      "x-client-os-version": "14",
      "x-client-brand": "samsung",
      "x-client-model": "SM-A146B",
      "x-app-version": "5.9.0 (87)",
      cookie: `tk_touch=${encodeURIComponent(JSON.stringify(touches))}`,
      ...headers,
    },
  });

describe("appSignInContext", () => {
  it("carries the install id, last touch and device to the callback", () => {
    const stored = addAppSignInContext(
      LINK,
      appRequest({ f: { t: now() - 500 }, l: { s: "whatsapp", m: "social", c: "diwali", t: now() - 60 } })
    );
    expect(stored.length).toBeLessThanOrEqual(500);
    expect(isAppDeepLink(stored)).toBe(true);

    const taken = takeAppSignInContext(stored, CALLBACK);
    expect(taken.redirectPath).toBe(LINK);
    const context = readVisitorContext(taken.appRequest!);
    expect(context.platform).toBe("android");
    expect(context.visitorId).toBe(INSTALL);
    expect(context.lastTouch?.source).toBe("share_whatsapp");
    expect(context.lastTouch?.utmCampaign).toBe("diwali");
    const device = signupDevice(taken.appRequest!, true);
    expect(device.client).toBe("android_app");
    expect(device.deviceType).toBe("mobile");
    expect(device.device).toBe("Samsung SM-A146B, Android 14, app 5.9.0 (87)");
  });

  it("keeps an untagged first touch as a direct visit", () => {
    const stored = addAppSignInContext(LINK, appRequest({ f: { t: now() - 60 } }, { "x-client-platform": "ios" }));
    const context = readVisitorContext(takeAppSignInContext(stored, CALLBACK).appRequest!);
    expect(context.platform).toBe("ios");
    expect(context.firstTouch?.source).toBe("direct");
    expect(context.lastTouch).toBeNull();
  });

  it("never outgrows the column, dropping the device before the source", () => {
    const long = "x".repeat(60);
    const stored = addAppSignInContext(
      LINK,
      appRequest(
        { l: { s: long, m: long, c: long, t: now() } },
        { "x-client-brand": long, "x-client-model": long, "x-app-version": long, "x-client-os": long }
      )
    );
    expect(stored.length).toBeLessThanOrEqual(500);
    const taken = takeAppSignInContext(stored, CALLBACK);
    expect(readVisitorContext(taken.appRequest!).lastTouch?.utmSource).toBe(long);
    expect(taken.appRequest!.headers.get("x-client-model")).toBeNull();

    const nearlyFull = `${LINK}?next=${"y".repeat(465)}`;
    expect(addAppSignInContext(nearlyFull, appRequest({}))).toBe(nearlyFull);
  });

  it("leaves requests without app headers as they were", () => {
    const old = new Request("https://testkart.in/_api/auth/oauth_authorize", { headers: { "user-agent": "okhttp/4.12.0" } });
    expect(addAppSignInContext(LINK, old)).toBe(LINK);
    expect(takeAppSignInContext(LINK, CALLBACK)).toEqual({ redirectPath: LINK, appRequest: null });
    expect(takeAppSignInContext("/student/dashboard?tab=1", CALLBACK).redirectPath).toBe("/student/dashboard?tab=1");
    expect(takeAppSignInContext(null, CALLBACK)).toEqual({ redirectPath: null, appRequest: null });
  });

  it("restores a link that already has a query", () => {
    const link = `${LINK}?from=profile`;
    expect(takeAppSignInContext(addAppSignInContext(link, appRequest({})), CALLBACK).redirectPath).toBe(link);
  });

  it("ignores a broken context but still returns the link", () => {
    spyOn(console, "error");
    expect(takeAppSignInContext(`${LINK}?app_ctx=bm90LWpzb24`, CALLBACK)).toEqual({
      redirectPath: LINK,
      appRequest: null,
    });
  });
});
