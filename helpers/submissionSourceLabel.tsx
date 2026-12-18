import type { SubmissionSource } from "./submissionClientInfo";
import { signupSourceLabel, type SignupChannel } from "./signupOrigin";

const CHANNELS: Record<string, SignupChannel> = {
  search: "search",
  social: "social",
  referral: "referral",
  direct: "direct",
};

/** The source of a store submission as admins read it, such as "Instagram ad"; null when none was recorded. */
export function submissionSourceLabel(source: Omit<SubmissionSource, "landingPath">): string | null {
  const { trafficSource, utmSource, utmMedium, utmCampaign, referrerHost } = source;
  if (!trafficSource) return null;
  if (trafficSource === "internal") return "Testkart";
  const paid = /^(cpc|ppc|ads?|paid.*)$/.test(utmMedium ?? "");
  const channel = paid ? "ads" : trafficSource.startsWith("share_") ? "share" : (CHANNELS[trafficSource] ?? "campaign");
  return signupSourceLabel({ channel, storedSource: null, utmSource, utmMedium, utmCampaign, referrerHost, method: null });
}