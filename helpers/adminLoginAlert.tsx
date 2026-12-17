import { sendAdminSecurityEmail } from "./adminSecurityEmail";
import { formatEmailDateTime } from "./emailBaseTemplate";
import { getClientIp } from "./getClientIp";
import { isCloudflareIp, normalizeIp } from "./trustedClientIp";
import { describeAdminDevice } from "./adminSessions";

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

type AlertedAdmin = { id: number; email: string; fullName: string };

async function describeEvent(admin: AlertedAdmin, request: Request, at: Date) {
  const ip = getClientIp(request);
  const country = (await lookupCountry(request, ip)) ?? "Unknown";
  return {
    ip: ip ?? "Unknown",
    country,
    details: [
      { label: "Account", value: admin.email },
      { label: "Time", value: formatEmailDateTime(at) },
      { label: "IP address", value: ip ?? "Unknown" },
      { label: "Country", value: country },
      { label: "Browser", value: describeAdminDevice(request.headers.get("user-agent")).label },
    ],
  };
}

/**
 * Tells an admin their account was just signed in to, with the IP, country and browser.
 * Never throws, so a mail or lookup failure cannot block the sign-in.
 */
export async function sendAdminLoginAlert(
  admin: AlertedAdmin,
  request: Request,
  signedInAt: Date
): Promise<void> {
  try {
    const { ip, country, details } = await describeEvent(admin, request, signedInAt);
    const result = await sendAdminSecurityEmail(admin.email, "admin_login_alert", {
      subject: `New admin sign-in from ${country}`,
      preheader: `Signed in from ${country} (${ip})`,
      heading: "New sign-in to your admin account",
      name: admin.fullName,
      paragraphs: ["Your Testkart admin account was just signed in to."],
      details,
      cta: { label: "Review my sessions", url: "https://testkart.in/admin/profile" },
      warning: "Change your password now and sign out every other session.",
    });
    if (!result.success) console.error(`Admin login alert failed for admin ${admin.id}:`, result.error);
  } catch (error) {
    console.error(`Admin login alert failed for admin ${admin.id}:`, error);
  }
}

/**
 * Tells an admin their password was just changed, by a reset link or from their profile.
 * Never throws: the change has already been saved.
 */
export async function sendAdminPasswordChangedAlert(
  admin: AlertedAdmin,
  request: Request,
  changedAt: Date,
  via: "reset" | "profile" = "reset"
): Promise<void> {
  try {
    const { ip, country, details } = await describeEvent(admin, request, changedAt);
    const result = await sendAdminSecurityEmail(admin.email, "admin_password_changed", {
      subject: "Your Testkart admin password was changed",
      preheader: `Changed from ${country} (${ip})`,
      heading: "Your password was changed",
      name: admin.fullName,
      paragraphs: [
        via === "reset"
          ? "The password for your Testkart admin account was just changed. You have been signed out everywhere, so sign in again with the new password."
          : "The password for your Testkart admin account was just changed from your profile. Your other devices have been signed out.",
      ],
      details,
      warning:
        via === "reset"
          ? "Someone else may have access to your email. Change your email password first."
          : "Someone else may know your old password. Use Forgot password on the admin sign-in page to set a new one now.",
    });
    if (!result.success) console.error(`Admin password changed alert failed for admin ${admin.id}:`, result.error);
  } catch (error) {
    console.error(`Admin password changed alert failed for admin ${admin.id}:`, error);
  }
}