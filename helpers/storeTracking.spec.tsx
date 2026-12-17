import { STORE_PAGE_TEMPLATES } from "./storePageTemplates";
import {
  EMPTY_STORE_TRACKING,
  readTracking,
  savedStoreTracking,
  storeTrackingSchema,
  trackerNames,
  trackerTextProblem,
  withTrackerText,
  type StoreTracking,
  type TrackingKey,
} from "./storeTracking";

const IDS: StoreTracking = {
  googleAnalytics: "G-AB12CD34EF",
  clarity: "abcde12345",
  hotjar: "1234567",
  metaPixel: "123456789012345",
  googleAds: "AW-123456789",
  googleAdsLabel: "AbC-D_efG-h12_34567",
  snapchat: "6abc82ca-4a3a-4391-98ba-0317a8471234",
  linkedIn: "1234567",
  linkedInConversion: "7654321",
};

const read = (key: TrackingKey, value: string) => readTracking({ ...EMPTY_STORE_TRACKING, [key]: value });

describe("readTracking", () => {
  it("keeps every well-formed ID and leaves blanks blank", () => {
    expect(readTracking(IDS)).toEqual({ tracking: IDS, errors: {} });
    expect(readTracking(EMPTY_STORE_TRACKING)).toEqual({ tracking: EMPTY_STORE_TRACKING, errors: {} });
  });

  it("finds the ID in the code each service hands out", () => {
    const snippets: [TrackingKey, string, string][] = [
      ["googleAnalytics", `<script async src="https://www.googletagmanager.com/gtag/js?id=G-AB12CD34EF"></script><script>gtag('config', 'G-AB12CD34EF');</script>`, IDS.googleAnalytics],
      ["clarity", `<script>(function(c,l,a,r,i,t,y){t.src="https://www.clarity.ms/tag/"+i;})(window, document, "clarity", "script", "abcde12345");</script>`, IDS.clarity],
      ["hotjar", `h._hjSettings={hjid:1234567,hjsv:6};`, IDS.hotjar],
      ["hotjar", `<script src="https://t.contentsquare.net/uxa/1a2b3c4d5e6f7.js"></script>`, "1a2b3c4d5e6f7"],
      ["metaPixel", `fbq('init', '123456789012345'); fbq('track', 'PageView');`, IDS.metaPixel],
      ["snapchat", `snaptr('init', '6ABC82CA-4a3a-4391-98ba-0317a8471234', {'user_email': 'x'});`, IDS.snapchat],
      ["linkedIn", `_linkedin_partner_id = "1234567";`, IDS.linkedIn],
    ];
    for (const [key, code, id] of snippets) expect(read(key, code).tracking[key]).toBe(id);
  });

  it("splits a Google Ads purchase code into its ID and label", () => {
    const { tracking, errors } = read("googleAds", `gtag('event', 'conversion', {'send_to': 'AW-123456789/AbC-D_efG-h12_34567'});`);
    expect(errors).toEqual({});
    expect(tracking.googleAds).toBe(IDS.googleAds);
    expect(tracking.googleAdsLabel).toBe(IDS.googleAdsLabel);
  });

  it("refuses the wrong ID, tag managers and scripts", () => {
    expect(read("googleAnalytics", "UA-12345-1").errors.googleAnalytics).toContain("G-");
    expect(read("googleAnalytics", "GTM-ABC123").errors.googleAnalytics).toContain("Tag Manager");
    expect(read("googleAdsLabel", "AW-123456789").errors.googleAdsLabel).toBeDefined();
    expect(read("metaPixel", `<script src="https://evil.example/x.js"></script>`).errors.metaPixel).toBeDefined();
    expect(read("clarity", `abcde12345"><script>`).errors.clarity).toBeDefined();
  });

  it("needs the ID a label or conversion belongs to", () => {
    expect(read("googleAdsLabel", IDS.googleAdsLabel).errors.googleAds).toBeDefined();
    expect(read("linkedInConversion", IDS.linkedInConversion).errors.linkedIn).toBeDefined();
  });
});

describe("storeTrackingSchema", () => {
  it("answers with tidy IDs and points at the wrong field", () => {
    expect(storeTrackingSchema.parse({ ...EMPTY_STORE_TRACKING, googleAnalytics: " g-ab12cd34ef " }).googleAnalytics).toBe("G-AB12CD34EF");
    const refused = storeTrackingSchema.safeParse({ ...EMPTY_STORE_TRACKING, metaPixel: "abc" });
    expect(refused.success ? null : refused.error.issues[0].path).toEqual(["metaPixel"]);
  });
});

describe("savedStoreTracking", () => {
  it("reads what is saved and ignores anything else", () => {
    expect(savedStoreTracking({ tracking: IDS })).toEqual(IDS);
    for (const settings of [null, {}, { tracking: null }, { tracking: { clarity: 5 } }]) {
      expect(savedStoreTracking(settings)).toEqual(EMPTY_STORE_TRACKING);
    }
  });
});

describe("privacy policy text", () => {
  const template = STORE_PAGE_TEMPLATES.privacy;
  const some = { ...EMPTY_STORE_TRACKING, googleAnalytics: IDS.googleAnalytics, metaPixel: IDS.metaPixel };

  it("names the services, follows a change and goes back to the template", () => {
    const text = withTrackerText(template, some);
    expect(text).toContain("The store also uses Google Analytics and Meta Pixel.");
    expect(text).toContain("with the services named in section 5");
    expect(text).not.toContain("does not use advertising or analytics trackers");
    expect(withTrackerText(text, some)).toBe(text);
    expect(withTrackerText(text, { ...some, metaPixel: "" })).toContain("The store also uses Google Analytics.");
    expect(withTrackerText(text, EMPTY_STORE_TRACKING)).toBe(template);
    expect(withTrackerText(template, EMPTY_STORE_TRACKING)).toBe(template);
  });

  it("leaves the teacher's own wording alone but says what it misses", () => {
    const own = "<p>We use Google Analytics.</p>";
    expect(withTrackerText(own, some)).toBe(own);
    expect(trackerTextProblem(own, some)).toBe("It does not mention Meta Pixel.");
    expect(trackerTextProblem(template, some)).toContain("uses no trackers");
    expect(trackerTextProblem(withTrackerText(template, some), some)).toBeNull();
    expect(trackerTextProblem(template, EMPTY_STORE_TRACKING)).toBeNull();
  });

  it("does not list the label and conversion fields as services", () => {
    expect(trackerNames(IDS).length).toBe(7);
  });
});
