// UTM tagging for links inside emails.
//
// Every email with a `campaign` (getBrandedEmailHtml) has its testkart.in links
// tagged, so a click lands in analytics and in the visitor touch
// (helpers/installVisitorTracking) as email traffic and any purchase that
// follows is credited to it:
//
//   utm_source   testkart
//   utm_medium   email (autopilot links: the message channel, see endpoints/go_GET)
//   utm_campaign which email: student_*, teacher_*, a template key, autopilot_*
//   utm_content  which link: cta, header, logo or link (a link in the body)
//
// Student mail is tagged by default (STUDENT_DEFAULT_CAMPAIGN when the sender
// names no campaign). Teacher and admin mail always names one. Neutral mail is
// tagged only when it names one, so a one-time security link such as a password
// reset stays untagged.
//
// The CRM onboarding sequence (helpers/teacherOnboardingContent) builds its own
// links with utm_source=testkart_crm, so the two are separable in reports.

export const EMAIL_UTM_SOURCE = "testkart";
export const EMAIL_UTM_MEDIUM = "email";

/** utm_campaign for student mail whose sender names none. */
export const STUDENT_DEFAULT_CAMPAIGN = "student_email";

/** "student_<key>" for a student template key, without doubling the prefix. */
export const studentEmailCampaign = (key: string): string =>
  key.startsWith("student_") ? key : `student_${key}`;

// Only our own links are tagged. A Play Store badge or a link on another host is
// left alone.
const TRACKED_HOSTS = new Set(["testkart.in", "www.testkart.in"]);

// Tracked click links carry their tags on the redirect (endpoints/go_GET);
// unsubscribe and pay links are not engagement.
const UNTRACKED_PATHS = /^\/(_api\/|email\/unsubscribe|pay\/)/;

/**
 * Adds utm_source, utm_medium, utm_campaign and utm_content to a Testkart URL.
 *
 * Returns the URL untouched when it is not an http(s) Testkart URL (mailto:, a
 * relative path, another host), when its path is untracked, when it already
 * carries a utm_source, or when it still holds a {{placeholder}} - URL() would
 * percent-encode the braces and break the substitution, so a template fills
 * the URL first and is tagged after.
 */
export const trackedEmailUrl = (
  url: string,
  campaign: string,
  content = "cta"
): string => {
  if (url.includes("{{")) return url;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return url;
  if (!TRACKED_HOSTS.has(parsed.hostname)) return url;
  if (UNTRACKED_PATHS.test(parsed.pathname)) return url;
  if (parsed.searchParams.has("utm_source")) return url;

  parsed.searchParams.set("utm_source", EMAIL_UTM_SOURCE);
  parsed.searchParams.set("utm_medium", EMAIL_UTM_MEDIUM);
  parsed.searchParams.set("utm_campaign", campaign);
  parsed.searchParams.set("utm_content", content);
  return parsed.toString();
};

/**
 * Tags every double-quoted http(s) href in an HTML fragment with
 * trackedEmailUrl. Hrefs are read with &amp; decoded and written back escaped.
 * Links that are already tagged or not ours are left byte-for-byte as they were.
 */
export const tagEmailLinks = (html: string, campaign: string, content = "link"): string =>
  html.replace(/href="(https?:\/\/[^"]+)"/gi, (whole, raw: string) => {
    const url = raw.replace(/&amp;/g, "&");
    const tagged = trackedEmailUrl(url, campaign, content);
    return tagged === url ? whole : `href="${tagged.replace(/&/g, "&amp;")}"`;
  });
