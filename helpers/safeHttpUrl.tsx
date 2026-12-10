/**
 * Returns the value as an absolute http(s) URL, or null when it is anything
 * else. For href/src values that come from user-editable fields (a teacher's
 * website or social links, an institute's website), so a stored
 * "javascript:", "data:" or "vbscript:" value never reaches a link.
 *
 * A scheme-less value such as "example.com/page" gets "https://" in front,
 * matching how the profile editor saves websites. Pure, so it gives the same
 * answer on the server render and in the browser.
 */
export function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  // Browsers drop tabs and newlines anywhere in a URL and trim leading and
  // trailing control characters and spaces before reading the scheme, so do
  // the same before deciding what the scheme is.
  const raw = value
    .replace(/[\t\n\r]/g, "")
    // eslint-disable-next-line no-control-regex
    .replace(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, "");
  if (!raw) return null;
  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(raw);
  try {
    const url = new URL(hasScheme ? raw : `https://${raw}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname) return null;
    return url.toString();
  } catch {
    return null;
  }
}
