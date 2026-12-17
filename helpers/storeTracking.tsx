import { z } from "zod";
import { listInWords } from "./storePages";

/*
 * The analytics and ad services a teacher connects to their website. Client-safe, so the form and the
 * server agree. TeachApp reads them from stores.settings.tracking (its lib/tracking.ts) and loads them
 * only on that teacher's website, never on testkart.in. Change a field on both sides together.
 *
 * Only IDs are kept. Tag managers and pasted scripts are refused, because they could run any code on
 * pages where students are signed in.
 */

export const TRACKING_KEYS = [
  "googleAnalytics",
  "clarity",
  "hotjar",
  "metaPixel",
  "googleAds",
  "googleAdsLabel",
  "snapchat",
  "linkedIn",
  "linkedInConversion",
] as const;

export type TrackingKey = (typeof TRACKING_KEYS)[number];
export type StoreTracking = Record<TrackingKey, string>;

export const EMPTY_STORE_TRACKING: StoreTracking = {
  googleAnalytics: "",
  clarity: "",
  hotjar: "",
  metaPixel: "",
  googleAds: "",
  googleAdsLabel: "",
  snapchat: "",
  linkedIn: "",
  linkedInConversion: "",
};

/** Names used in the privacy policy, for the fields that load a service. */
const SERVICES: Partial<Record<TrackingKey, string>> = {
  googleAnalytics: "Google Analytics",
  clarity: "Microsoft Clarity",
  hotjar: "Hotjar",
  metaPixel: "Meta Pixel",
  googleAds: "Google Ads",
  snapchat: "Snapchat Pixel",
  linkedIn: "LinkedIn Insight Tag",
};

type Rule = {
  /** The whole value, when the teacher typed only the ID. */
  id: RegExp;
  /** Where the ID sits in the code the service hands out. The first group is the ID. */
  code: RegExp[];
  tidy?: (id: string) => string;
  error: string;
};

const upper = (id: string) => id.toUpperCase();
const lower = (id: string) => id.toLowerCase();

const RULES: Record<TrackingKey, Rule> = {
  googleAnalytics: {
    id: /^G-[A-Z0-9]{6,12}$/i,
    code: [/["'=](G-[A-Z0-9]{6,12})["'\s&]/i],
    tidy: upper,
    error: "Enter a Google Analytics 4 measurement ID. It starts with G-.",
  },
  clarity: {
    id: /^[a-z0-9]{8,12}$/i,
    code: [/clarity\.ms\/tag\/([a-z0-9]{8,12})\b/i, /["']clarity["']\s*,\s*["']script["']\s*,\s*["']([a-z0-9]{8,12})["']/i],
    error: "Enter a Clarity project ID. It is about 10 letters and digits.",
  },
  hotjar: {
    id: /^(?:\d{4,9}|[0-9a-f]{10,20})$/i,
    code: [/hjid\s*:\s*(\d{4,9})\b/, /contentsquare\.net\/uxa\/([0-9a-f]{10,20})\.js/i],
    tidy: lower,
    error: "Enter a Hotjar site ID, or paste the code Hotjar gives you.",
  },
  metaPixel: {
    id: /^\d{10,20}$/,
    code: [/fbq\(\s*["']init["']\s*,\s*["'](\d{10,20})["']/, /facebook\.com\/tr\?id=(\d{10,20})\b/],
    error: "Enter a Meta Pixel ID. It is about 15 digits.",
  },
  googleAds: {
    id: /^AW-\d{8,12}$/i,
    code: [/\b(AW-\d{8,12})\b/i],
    tidy: upper,
    error: "Enter a Google Ads ID. It starts with AW-.",
  },
  googleAdsLabel: {
    id: /^[\w-]{10,40}$/,
    code: [/\bAW-\d{8,12}\/([\w-]{10,40})/i],
    error: "Enter the conversion label, the part after the slash in AW-123456789/label.",
  },
  snapchat: {
    id: /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i,
    code: [/snaptr\(\s*["']init["']\s*,\s*["']([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})["']/i],
    tidy: lower,
    error: "Enter a Snap Pixel ID. It looks like 1a2b3c4d-1a2b-1a2b-1a2b-1a2b3c4d5e6f.",
  },
  linkedIn: {
    id: /^\d{4,10}$/,
    code: [/_linkedin_partner_id\s*=\s*["'](\d{4,10})["']/, /[?&]pid=(\d{4,10})\b/],
    error: "Enter a LinkedIn partner ID. It is only digits.",
  },
  linkedInConversion: {
    id: /^\d{4,12}$/,
    code: [/conversion_id["']?\s*[:=]\s*["']?(\d{4,12})\b/i, /[?&]conversionId=(\d{4,12})\b/i],
    error: "Enter a LinkedIn conversion ID. It is only digits.",
  },
};

/** The ID in what the teacher typed or pasted, or null when there is none. */
function findId(key: TrackingKey, raw: string): string | null {
  const { id, code, tidy = (value: string) => value } = RULES[key];
  const text = raw.trim();
  // A label is any run of letters, so an AW- ID typed there would pass as one.
  if (id.test(text) && !(key === "googleAdsLabel" && /^AW-/i.test(text))) return tidy(text);
  for (const pattern of code) {
    const found = pattern.exec(text)?.[1];
    if (found) return tidy(found);
  }
  return null;
}

/** Turns what the teacher typed into IDs, with a message for each field that has none. */
export function readTracking(input: StoreTracking): { tracking: StoreTracking; errors: Partial<Record<TrackingKey, string>> } {
  const tracking = { ...EMPTY_STORE_TRACKING };
  const errors: Partial<Record<TrackingKey, string>> = {};
  const values = { ...input };
  // The purchase code from Google Ads holds both the ID and the label.
  if (!values.googleAdsLabel.trim() && /\bAW-\d+\//i.test(values.googleAds)) values.googleAdsLabel = values.googleAds;

  for (const key of TRACKING_KEYS) {
    if (!values[key].trim()) continue;
    const id = findId(key, values[key]);
    if (id) tracking[key] = id;
    else errors[key] = /\bGTM-[A-Z0-9]+/i.test(values[key]) ? "Google Tag Manager is not supported. Add each service here by its own ID." : RULES[key].error;
  }
  if (tracking.googleAdsLabel && !tracking.googleAds && !errors.googleAds) errors.googleAds = "Add the Google Ads ID this label belongs to.";
  if (tracking.linkedInConversion && !tracking.linkedIn && !errors.linkedIn) errors.linkedIn = "Add the partner ID this conversion belongs to.";
  return { tracking, errors };
}

const field = z.string().max(5000, "That is too long. Paste only the ID.");

export const storeTrackingSchema = z
  .object(Object.fromEntries(TRACKING_KEYS.map((key) => [key, field])) as Record<TrackingKey, typeof field>)
  .transform((input, ctx) => {
    const { tracking, errors } = readTracking(input);
    for (const [key, message] of Object.entries(errors)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message });
    return tracking;
  });

/** What stores.settings holds, with a blank for every service not connected. */
export function savedStoreTracking(settings: unknown): StoreTracking {
  const raw = (settings as { tracking?: unknown } | null)?.tracking;
  const tracking = { ...EMPTY_STORE_TRACKING };
  if (!raw || typeof raw !== "object") return tracking;
  for (const key of TRACKING_KEYS) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value === "string") tracking[key] = value;
  }
  return tracking;
}

export const trackerNames = (tracking: StoreTracking): string[] =>
  TRACKING_KEYS.flatMap((key) => (tracking[key] && SERVICES[key] ? [SERVICES[key]] : []));

/*
 * The privacy policy template has two sentences that depend on the services connected. They are
 * swapped as a pair, and only while they still read exactly as we wrote them.
 */
const COOKIES_NONE = "The store does not use advertising or analytics trackers.";
const COOKIES_SOME =
  /The store also uses [^.<]+\. These services set cookies of their own to count visits, show us how pages are used and measure our advertising\. They receive the pages you open, what you do on them, your IP address and device, and the products and amount of a purchase\. Some of them record visits, which can include what the page shows, such as your name and orders\./;
const SHARING_NONE = "service providers so the store can work, and when the law requires it.";
const SHARING_SOME = "service providers so the store can work, with the services named in section 5, and when the law requires it.";

const cookiesSentence = (names: string[]) =>
  names.length === 0
    ? COOKIES_NONE
    : `The store also uses ${listInWords(names)}. These services set cookies of their own to count visits, show us how pages are used and measure our advertising. They receive the pages you open, what you do on them, your IP address and device, and the products and amount of a purchase. Some of them record visits, which can include what the page shows, such as your name and orders.`;

/** The privacy policy with our own sentences about trackers brought up to date. Anything the teacher reworded stays. */
export function withTrackerText(html: string, tracking: StoreTracking): string {
  const names = trackerNames(tracking);
  return html
    .replace(COOKIES_NONE, () => cookiesSentence(names))
    .replace(COOKIES_SOME, () => cookiesSentence(names))
    .replace(names.length > 0 ? SHARING_NONE : SHARING_SOME, names.length > 0 ? SHARING_SOME : SHARING_NONE);
}

/** What a privacy policy gets wrong about the services connected, or null when nothing is. */
export function trackerTextProblem(html: string, tracking: StoreTracking): string | null {
  const names = trackerNames(tracking);
  if (names.length === 0) return null;
  if (html.includes(COOKIES_NONE)) return `It says your website uses no trackers, but you added ${listInWords(names)}.`;
  const missing = names.filter((name) => !html.toLowerCase().includes(name.toLowerCase()));
  return missing.length > 0 ? `It does not mention ${listInWords(missing)}.` : null;
}
