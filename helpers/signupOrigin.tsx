import type { OrderPlatform } from "./orderAttribution";

/**
 * Where an account signed up from, as admins read it. Pure functions and
 * labels only, shared by the admin pages and the endpoints. The channel itself
 * is decided in SQL (helpers/signupOriginQuery), so the list filter and the
 * label always agree.
 */

export const SIGNUP_CHANNELS = [
  "search",
  "ai",
  "ads",
  "social",
  "share",
  "referral",
  "email",
  "campaign",
  "store",
  "app",
  "demo",
  "imported",
  "direct",
  "untracked",
  "unknown",
] as const;
export type SignupChannel = (typeof SIGNUP_CHANNELS)[number];

export const SIGNUP_CHANNEL_LABELS: Record<SignupChannel, string> = {
  search: "Search engines",
  ai: "AI assistants",
  ads: "Paid ads",
  social: "Social media",
  share: "Shared links",
  referral: "Other websites",
  email: "Emails",
  campaign: "Campaign links",
  store: "Teacher websites",
  app: "Testkart app",
  demo: "Demo requests",
  imported: "Imported",
  direct: "Direct visits",
  untracked: "App or untracked",
  unknown: "Not recorded",
};

export type SignupOrigin = {
  channel: SignupChannel;
  /** students.signup_source or teachers.signup_source. */
  storedSource: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  referrerHost: string | null;
  method: string | null;
};

export type SignupDetail = SignupOrigin & {
  /** Null for sign-ups recorded before the device was saved. */
  platform: OrderPlatform | null;
  /** "Samsung SM-A146B, Android 14, Chrome 156" */
  device: string | null;
  storeName: string | null;
  firstView: { kind: string; title: string | null } | null;
};

const STORED_SOURCE_LABELS: Record<string, string> = {
  odisha_jobs_teachapp: "Odisha Jobs TeachApp",
  teacher_twin: "Teacher's student account",
  demo_request: "Demo request",
  mocktestmeta: "Meta campaign, mock tests",
  livemeta: "Meta campaign, live",
  notesfb: "Facebook campaign, notes",
  fb: "Facebook campaign",
};

const AI_NAMES: [RegExp, string][] = [
  [/chatgpt|openai/, "ChatGPT"],
  [/perplexity/, "Perplexity"],
  [/gemini/, "Gemini"],
  [/copilot/, "Copilot"],
  [/claude/, "Claude"],
];

const SEARCH_NAMES: [RegExp, string][] = [
  [/google/, "Google search"],
  [/bing/, "Bing search"],
  [/yahoo/, "Yahoo search"],
  [/brave/, "Brave search"],
  [/duckduckgo/, "DuckDuckGo search"],
  [/yandex/, "Yandex search"],
];

const SOCIAL_NAMES: [RegExp, string][] = [
  [/^ig( |$)|instagram/, "Instagram"],
  [/^(fb|an)( |$)|facebook/, "Facebook"],
  [/^th( |$)|threads/, "Threads"],
  [/telegram|(^| )t\.me/, "Telegram"],
  [/whatsapp/, "WhatsApp"],
  [/youtu/, "YouTube"],
  [/linkedin|lnkd/, "LinkedIn"],
  [/(^| )(t\.co|x\.com|twitter)/, "X"],
  [/reddit/, "Reddit"],
  [/quora/, "Quora"],
];

const SHARE_NAMES: [RegExp, string][] = [
  [/^copy_link/, "Copied link"],
  [/^com\.testkart/, "Shared from the app"],
  [/^whatsapp/, "Shared on WhatsApp"],
  [/^telegram/, "Shared on Telegram"],
  [/^facebook/, "Shared on Facebook"],
  [/^linkedin/, "Shared on LinkedIn"],
  [/^x( |$)/, "Shared on X"],
];

const nameIn = (names: [RegExp, string][], text: string): string | null =>
  names.find(([pattern]) => pattern.test(text))?.[1] ?? null;

/** The one-line source shown in the lists, such as "Google search" or "Instagram ad". */
export function signupSourceLabel(origin: SignupOrigin): string {
  const text = [origin.utmSource, origin.referrerHost].filter(Boolean).join(" ").toLowerCase();
  switch (origin.channel) {
    case "imported":
    case "demo":
      return STORED_SOURCE_LABELS[origin.storedSource ?? ""] ?? origin.storedSource ?? SIGNUP_CHANNEL_LABELS[origin.channel];
    case "campaign":
      return STORED_SOURCE_LABELS[origin.storedSource ?? ""] ?? origin.storedSource ?? origin.utmSource ?? "Campaign link";
    case "search":
      return nameIn(SEARCH_NAMES, text) ?? "Search engine";
    case "ai":
      return nameIn(AI_NAMES, text) ?? "AI assistant";
    case "ads": {
      if (/google/.test(text)) return "Google ad";
      const network = nameIn(SOCIAL_NAMES, text);
      return network ? `${network} ad` : "Paid ad";
    }
    case "social":
      return nameIn(SOCIAL_NAMES, text) ?? "Social media";
    case "share":
      return nameIn(SHARE_NAMES, text) ?? "Shared link";
    case "referral":
      return origin.referrerHost ?? "Other website";
    case "email":
      return origin.utmSource?.startsWith("testkart") ? "Testkart email" : "Email";
    case "store":
      return "Teacher website";
    case "app":
      return "Testkart app";
    case "direct":
      return "Direct visit";
    case "untracked":
      return "App or untracked";
    case "unknown":
      return "Not recorded";
  }
}

const METHOD_LABELS: Record<string, string> = {
  oauth: "Google",
  google: "Google",
  apple: "Apple",
  email_otp: "Email OTP",
  mobile_otp: "Mobile OTP",
  password: "Password",
  login_link: "Sign-in link",
  claim_link: "Claim link",
};

export function signInMethodLabel(method: string): string {
  return METHOD_LABELS[method] ?? method.replace(/_/g, " ");
}

/** Why a source is missing or vague, for the details view. Null when there is nothing to explain. */
export function signupOriginNote(channel: SignupChannel): string | null {
  switch (channel) {
    case "unknown":
      return "Sources have been recorded since 14-11-2026. Earlier sign-ups, and some later Google sign-ups in the app, have none.";
    case "untracked":
      return "No visit data came with this sign-up. Most of these are from the Android app, the rest from browsers that block cookies.";
    case "direct":
      return "Opened Testkart without a link we can trace, for example by typing the address or from a bookmark.";
    default:
      return null;
  }
}