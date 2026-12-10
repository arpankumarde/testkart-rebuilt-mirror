import { apiOriginGuard } from "./apiOriginGuard";

const CLOUDFLARE_EDGE = "172.71.191.31";
const OTHER_EDGE = "44.201.56.47";

function call(host: string | null, edge: string | null, url = "https://testkart.in/_api/auth/session") {
  const headers: Record<string, string> = {};
  if (host !== null) headers.host = host;
  if (edge !== null) headers["x-floot-client-ip"] = edge;
  return apiOriginGuard(new Request(url, { headers }), "auth/session_GET");
}

describe("apiOriginGuard", () => {
  beforeEach(() => spyOn(console, "warn"));

  it("lets testkart.in through when Cloudflare connected", () => {
    expect(call("testkart.in", CLOUDFLARE_EDGE)).toBeNull();
    expect(call("www.testkart.in", CLOUDFLARE_EDGE)).toBeNull();
    expect(call("testkart.in", "2a06:98c0::1")).toBeNull();
  });

  it("refuses testkart.floot.app from anywhere", async () => {
    for (const host of ["testkart.floot.app", "TestKart.Floot.App", "testkart.floot.app:443", "testkart.floot.app."]) {
      const refused = call(host, OTHER_EDGE);
      expect(refused?.status).toBe(403);
      expect(await refused?.text()).toBe("Forbidden");
    }
    expect(call("testkart.floot.app", CLOUDFLARE_EDGE)?.status).toBe(403);
  });

  it("refuses testkart.in reached without Cloudflare", () => {
    expect(call("testkart.in", OTHER_EDGE)?.status).toBe(403);
    expect(call("www.testkart.in", OTHER_EDGE)?.status).toBe(403);
  });

  it("reads the edge from cloudfront-viewer-address when x-floot-client-ip is absent", () => {
    const viaCf = new Request("https://testkart.in/_api/x", {
      headers: { host: "testkart.in", "cloudfront-viewer-address": `${CLOUDFLARE_EDGE}:9354` },
    });
    expect(apiOriginGuard(viaCf, "x")).toBeNull();
    const direct = new Request("https://testkart.in/_api/x", {
      headers: { host: "testkart.in", "cloudfront-viewer-address": `${OTHER_EDGE}:51210` },
    });
    expect(apiOriginGuard(direct, "x")?.status).toBe(403);
  });

  it("leaves the preview and unknown edge cases alone", () => {
    expect(call("0fa46dc5-6d3f-4c0c-a8c0-1b8c4a27f006.sandbox.floot.app", OTHER_EDGE)).toBeNull();
    expect(call("testkart.in", null)).toBeNull();
  });

  it("falls back to the URL host when no Host header is present", () => {
    expect(call(null, OTHER_EDGE, "https://testkart.floot.app/_api/auth/session")?.status).toBe(403);
  });
});
