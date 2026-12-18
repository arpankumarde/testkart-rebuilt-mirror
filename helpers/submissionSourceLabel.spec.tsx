import { submissionSourceLabel } from "./submissionSourceLabel";

const none = { trafficSource: null, utmSource: null, utmMedium: null, utmCampaign: null, referrerHost: null };

describe("submissionSourceLabel", () => {
  it("names the source in words", () => {
    expect(submissionSourceLabel({ ...none, trafficSource: "search", referrerHost: "google.com" })).toBe("Google search");
    expect(submissionSourceLabel({ ...none, trafficSource: "social", utmSource: "instagram", utmMedium: "paid_social" })).toBe("Instagram ad");
    expect(submissionSourceLabel({ ...none, trafficSource: "share_whatsapp", utmSource: "whatsapp" })).toBe("Shared on WhatsApp");
    expect(submissionSourceLabel({ ...none, trafficSource: "direct" })).toBe("Direct visit");
  });

  it("returns null when nothing was recorded", () => {
    expect(submissionSourceLabel(none)).toBeNull();
  });
});