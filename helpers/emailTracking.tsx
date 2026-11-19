// UTM tagging for links inside service emails.
//
// Teacher and admin emails tag their call-to-action and the console link in the
// header, so traffic from them is attributable in analytics. Student emails do
// not tag yet: their dashboard traffic is attributed as direct today, and
// tagging it would move those numbers. Tagging is opt-in through the `campaign`
// option of getBrandedEmailHtml, so nothing is tagged by accident - a one-time
// security link such as a password reset deliberately leaves it off.
//
// The CRM onboarding sequence (helpers/teacherOnboardingContent) builds its own
// links with utm_source=testkart_crm. Service mail uses utm_source=testkart, so
// the two are separable in reports.

export const EMAIL_UTM_SOURCE = "testkart";
export const EMAIL_UTM_MEDIUM = "email";

// Only our own links are tagged. A Play Store badge or a link on another host is
// left alone.
const TRACKED_HOSTS = new Set(["testkart.in", "www.testkart.in"]);

/**
 * Adds utm_source, utm_medium, utm_campaign and utm_content to a Testkart URL.
 *
 * Returns the URL untouched when it is not an http(s) Testkart URL (mailto:, a
 * relative path, another host), when it already carries a utm_source, or when it
 * still holds a {{placeholder}} - URL() would percent-encode the braces and
 * break the substitution, so a template fills the URL first and is tagged after.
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
  if (parsed.searchParams.has("utm_source")) return url;

  parsed.searchParams.set("utm_source", EMAIL_UTM_SOURCE);
  parsed.searchParams.set("utm_medium", EMAIL_UTM_MEDIUM);
  parsed.searchParams.set("utm_campaign", campaign);
  parsed.searchParams.set("utm_content", content);
  return parsed.toString();
};
