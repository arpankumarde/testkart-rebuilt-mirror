import superjson from "superjson";
import { affiliateVisitResponse, readAffiliateVisitToken } from "./affiliateVisitToken";

const APP_TOKEN = "app_token-0123456789abcdefghijklmnop";
const WEB_TOKEN = "web_token-0123456789abcdefghijklmnop";
const APP = { "X-Testkart-Client": "app" };

// jsdom's Request drops the Cookie header, so requests here are header bags.
const request = (headers: Record<string, string> = {}) => {
  const lower = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return { headers: { get: (name: string) => lower.get(name.toLowerCase()) ?? null } } as unknown as Request;
};

describe("readAffiliateVisitToken", () => {
  it("reads the web cookie", () => {
    expect(readAffiliateVisitToken(request({ Cookie: `a=1; tk_aff_visit=${WEB_TOKEN}; b=2` }))).toBe(WEB_TOKEN);
  });

  it("reads the app header, ahead of a cookie", () => {
    expect(readAffiliateVisitToken(request({ "X-Affiliate-Visit": APP_TOKEN }))).toBe(APP_TOKEN);
    expect(
      readAffiliateVisitToken(request({ "X-Affiliate-Visit": APP_TOKEN, Cookie: `tk_aff_visit=${WEB_TOKEN}` }))
    ).toBe(APP_TOKEN);
  });

  it("ignores a malformed header and falls back to the cookie", () => {
    for (const bad of ["short", "x".repeat(65), `${APP_TOKEN}' OR 1=1`, ""]) {
      expect(readAffiliateVisitToken(request({ "X-Affiliate-Visit": bad }))).toBeUndefined();
      expect(readAffiliateVisitToken(request({ "X-Affiliate-Visit": bad, Cookie: `tk_aff_visit=${WEB_TOKEN}` }))).toBe(
        WEB_TOKEN
      );
    }
  });

  it("finds nothing on older app builds, which send neither", () => {
    expect(readAffiliateVisitToken(request({ Authorization: "Bearer x" }))).toBeUndefined();
  });
});

describe("affiliateVisitResponse", () => {
  it("redirects a browser with the 30-day cookie", () => {
    const res = affiliateVisitResponse(request(), "/course/a", WEB_TOKEN);
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/course/a");
    expect(res.headers.get("Set-Cookie")).toBe(
      `tk_aff_visit=${WEB_TOKEN}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`
    );
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("clears the cookie for the link's owner and leaves it alone when the session check failed", () => {
    expect(affiliateVisitResponse(request(), "/course/a", null).headers.get("Set-Cookie")).toBe(
      "tk_aff_visit=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax"
    );
    expect(affiliateVisitResponse(request(), "/course/a", undefined).headers.get("Set-Cookie")).toBeNull();
  });

  it("answers the app with JSON and never a cookie or redirect", async () => {
    const read = async (token: string | null | undefined) => {
      const res = affiliateVisitResponse(request(APP), "/bundles/b", token);
      expect(res.status).toBe(200);
      expect(res.headers.get("Set-Cookie")).toBeNull();
      expect(res.headers.get("Location")).toBeNull();
      expect(res.headers.get("Cache-Control")).toBe("private, no-store");
      return superjson.parse<{ path: string; token?: string | null }>(await res.text());
    };
    expect(await read(APP_TOKEN)).toEqual({ path: "/bundles/b", token: APP_TOKEN });
    expect(await read(null)).toEqual({ path: "/bundles/b", token: null });
    expect("token" in (await read(undefined))).toBeFalse();
  });
});
