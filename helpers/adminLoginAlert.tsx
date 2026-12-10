import { sendEmail } from "./sendEmail";
import {
  escapeEmailHtml as esc,
  formatEmailDateTime,
  getBrandedEmailHtml,
} from "./emailBaseTemplate";
import { getClientIp } from "./getClientIp";
import { isCloudflareIp, normalizeIp } from "./trustedClientIp";
import { describeAdminDevice } from "./adminSessions";

const SECURITY_FROM = "security@mail.testkart.in";

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

function countryName(code: string | null | undefined): string | null {
  const upper = code?.trim().toUpperCase();
  // XX and T1 are Cloudflare's "unknown" and Tor markers.
  if (!upper || !/^[A-Z]{2}$/.test(upper) || upper === "XX") return upper === "T1" ? "Tor network" : null;
  try {
    return regionNames.of(upper) ?? upper;
  } catch {
    return upper;
  }
}

/**
 * CF-IPCountry is trusted only when the connecting address is Cloudflare's, the same rule
 * helpers/trustedClientIp uses for CF-Connecting-IP. Otherwise the IP is looked up on country.is.
 */
async function lookupCountry(request: Request, ip: string | null): Promise<string | null> {
  const edge = normalizeIp(request.headers.get("x-floot-client-ip"));
  if (edge && isCloudflareIp(edge)) {
    const fromHeader = countryName(request.headers.get("cf-ipcountry"));
    if (fromHeader) return fromHeader;
  }
  if (!ip) return null;
  try {
    const response = await fetch(`https://api.country.is/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { country?: string };
    return countryName(body.country);
  } catch {
    return null;
  }
}

/**
 * Tells an admin their account was just signed in to, with the IP, country and browser.
 * Never throws, so a mail or lookup failure cannot block the sign-in.
 */
export async function sendAdminLoginAlert(
  admin: { id: number; email: string; fullName: string },
  request: Request,
  signedInAt: Date
): Promise<void> {
  try {
    const ip = getClientIp(request);
    const country = (await lookupCountry(request, ip)) ?? "Unknown";
    const device = describeAdminDevice(request.headers.get("user-agent")).label;
    const when = formatEmailDateTime(signedInAt);
    const ipText = ip ?? "Unknown";

    const html = getBrandedEmailHtml({
      title: "New sign-in to your Testkart admin account",
      preheaderText: `Signed in from ${country} (${ipText})`,
      audience: "admin",
      campaign: "admin_login_alert",
      eyebrow: "Security",
      tone: "blue",
      heading: "New sign-in to the admin panel",
      bodyHtml: `<p style="margin:0;">Hi ${esc(admin.fullName)}, your Testkart admin account was just signed in to.</p>`,
      table: [
        { label: "Account", value: esc(admin.email) },
        { label: "Time", value: esc(when), emphasize: true },
        { label: "IP address", value: esc(ipText), emphasize: true },
        { label: "Country", value: esc(country), emphasize: true },
        { label: "Browser", value: esc(device) },
      ],
      afterCtaHtml:
        '<p style="margin:0;">If this was not you, change your password now and sign out every other session from your profile.</p>',
      ctaLabel: "Review my sessions",
      ctaUrl: "https://testkart.in/admin/profile",
    });

    const result = await sendEmail({
      to: admin.email,
      subject: `New admin sign-in from ${country}`,
      html,
      text: `Your Testkart admin account (${admin.email}) was signed in to on ${when}. IP address: ${ipText}. Country: ${country}. Browser: ${device}. If this was not you, change your password and sign out every other session at https://testkart.in/admin/profile`,
      fromName: "Testkart Security",
      fromAddress: SECURITY_FROM,
      tags: [{ name: "category", value: "admin_login_alert" }],
    });
    if (!result.success) console.error(`Admin login alert failed for admin ${admin.id}:`, result.error);
  } catch (error) {
    console.error(`Admin login alert failed for admin ${admin.id}:`, error);
  }
}