import { createHmac } from "crypto";
import { getSubmissionClientInfo } from "./submissionClientInfo";
import { teachAppSigningInput, verifyTeachAppCall } from "./teachAppSignature";

const SECRET = "a".repeat(64);
const NOW = 1_800_000_000;
const BODY = "{}";
const ROUTE = "forms/respond";
const PHONE_UA =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const DEVICE = { s: "1080x2400", tp: 5, m: "SM-A546E", pv: "16.0.0" };

async function fromStore(context: Record<string, unknown> | string, secret = SECRET) {
  const signature = createHmac("sha256", secret)
    .update(teachAppSigningInput({ timestamp: String(NOW), method: "POST", route: ROUTE, store: "1", clientIp: "122.161.53.65", body: BODY }))
    .digest("hex");
  const request = new Request(`https://testkart.in/_api/${ROUTE}`, {
    method: "POST",
    body: BODY,
    headers: {
      "x-teachapp-timestamp": String(NOW),
      "x-teachapp-store": "1",
      "x-teachapp-client-ip": "122.161.53.65",
      "x-teachapp-signature": signature,
      "x-teachapp-client-user-agent": PHONE_UA,
      "x-teachapp-client-context": typeof context === "string" ? context : encodeURIComponent(JSON.stringify(context)),
      "x-floot-client-ip": "3.90.1.2",
    },
  });
  await verifyTeachAppCall(request, NOW);
  return getSubmissionClientInfo(request);
}

describe("getSubmissionClientInfo", () => {
  beforeEach(() => {
    (process.env as Record<string, string | undefined>).TEACHAPP_SHARED_SECRET = SECRET;
  });

  it("keeps the student's address, device and campaign from a teacher's website", async () => {
    const info = await fromStore({ ...DEVICE, us: "Instagram", um: "paid", uc: "ssc_january", rh: "l.instagram.com", lp: "/events/cgl?x=1" });
    expect(info.clientIp).toBe("122.161.53.65");
    expect(info.clientDeviceModel).toBe("SM-A546E");
    expect(info.clientReferrer).toBe("instagram");
    expect(info.trafficSource).toBe("campaign");
    expect([info.utmSource, info.utmMedium, info.utmCampaign]).toEqual(["instagram", "paid", "ssc_january"]);
    expect(info.referrerHost).toBe("l.instagram.com");
    expect(info.landingPath).toBe("/events/cgl");
  });

  it("reads the single label when that is all the website sent", async () => {
    expect((await fromStore({ ...DEVICE, r: "google.com" })).trafficSource).toBe("search");
    const shared = await fromStore({ ...DEVICE, r: "whatsapp" });
    expect(shared.utmSource).toBe("whatsapp");
    expect(shared.trafficSource).toBe("share_whatsapp");
  });

  it("tells a direct visit from one with no source recorded", async () => {
    expect((await fromStore({ ...DEVICE, lp: "/" })).trafficSource).toBe("direct");
    expect((await fromStore(DEVICE)).trafficSource).toBeNull();
  });

  it("drops malformed values and survives a broken context", async () => {
    const odd = await fromStore({ ...DEVICE, us: "<script>", rh: "not a host", lp: "javascript:alert(1)", uc: 5 });
    expect([odd.trafficSource, odd.utmSource, odd.referrerHost, odd.landingPath, odd.utmCampaign]).toEqual([null, null, null, null, null]);
    const broken = await fromStore("%7Bbroken");
    expect(broken.trafficSource).toBeNull();
    expect(broken.clientIp).toBe("122.161.53.65");
  });

  it("ignores the website's details on an unverified call", async () => {
    const info = await fromStore({ ...DEVICE, us: "instagram" }, "c".repeat(64));
    expect(info.clientIp).toBe("3.90.1.2");
    expect(info.trafficSource).toBeNull();
  });

  it("reads the visitor cookies for a form opened on testkart.in", () => {
    const touch = { s: "google", m: "cpc", c: "forms", t: Math.floor(Date.now() / 1000) };
    const info = getSubmissionClientInfo(
      new Request("https://testkart.in/_api/forms/respond", {
        headers: { cookie: `tk_touch=${encodeURIComponent(JSON.stringify({ f: touch, l: touch }))}`, "user-agent": PHONE_UA },
      })
    );
    expect(info.trafficSource).toBe("campaign");
    expect([info.utmSource, info.utmMedium, info.utmCampaign]).toEqual(["google", "cpc", "forms"]);
  });
});