/*
 * Rules for teacher websites on TeachApp. Client-safe, so the form and the server agree.
 * The name and domain rules must match lib/hosts.ts in the TeachApp repo: it serves the
 * sites and answers "no store here" for anything these let through that it does not.
 */

export const STORE_ROOT_DOMAIN = "teachapp.in";
/** Student emails from a store are sent from <its name>@ this domain, which is verified in Resend. */
export const STORE_MAIL_DOMAIN = `mail.${STORE_ROOT_DOMAIN}`;

export const STORE_RENAME_EVERY_DAYS = 30;
/** How long an old name redirects to the new one and stays reserved for the same store. */
export const STORE_OLD_NAME_HELD_DAYS = 90;

const RESERVED_NAMES = new Set([
  "app",
  "www",
  "api",
  "admin",
  "mail",
  "cdn",
  "static",
  "assets",
  "media",
  "upload",
  "files",
  "status",
  "help",
  "support",
  "docs",
  "blog",
  "store",
  "shop",
  "pay",
  "checkout",
  "billing",
  "login",
  "auth",
  "account",
  "dashboard",
  "teacher",
  "student",
  "staging",
  "dev",
  "test",
  "demo",
  "domains",
  "testkart",
  "teachapp",
  "digikind",
]);

const NAME_PATTERN = /^[a-z0-9](?:[a-z0-9]|-(?!-))*[a-z0-9]$/;

/** Why a store name cannot be used, or null when it is well formed. Whether it is free is a server question. */
export function storeNameProblem(name: string): string | null {
  if (name.length < 3 || name.length > 30) return "Use 3 to 30 characters.";
  if (!NAME_PATTERN.test(name)) {
    return "Use lowercase letters, digits and single hyphens, starting and ending with a letter or digit.";
  }
  if (RESERVED_NAMES.has(name)) return "This name is reserved.";
  return null;
}

/** The teacher's profile slug turned into a usable store name, or "" when nothing usable is left. */
export function suggestStoreName(slug: string | null | undefined): string {
  const name = (slug ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 30)
    .replace(/^-+|-+$/g, "");
  return storeNameProblem(name) ? "" : name;
}

export const storeHost = (handle: string) => `${handle}.${STORE_ROOT_DOMAIN}`;

/** What a teacher's DNS records point at. The code proves the domain is theirs. */
export const domainTarget = (code: string) => `${code}.domains.${STORE_ROOT_DOMAIN}`;

const DOMAIN_PATTERN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

/* The middle part of endings such as .co.in and .org.uk, where the main domain has three parts. */
const SECOND_LEVEL = new Set([
  "ac",
  "co",
  "com",
  "edu",
  "firm",
  "gen",
  "gov",
  "ind",
  "info",
  "ltd",
  "me",
  "net",
  "nic",
  "org",
  "res",
  "sch",
]);

/** What the teacher typed or pasted, as a bare domain: no https://, www., path or trailing dot. */
export function cleanDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.$/, "")
    .replace(/^www\./, "");
}

/** Why a cleaned domain cannot be connected, or null when it is well formed. */
export function domainProblem(domain: string): string | null {
  if (!domain) return "Enter your domain, for example yourname.com.";
  if (domain.length > 249 || !DOMAIN_PATTERN.test(domain)) {
    return "That does not look like a domain. Enter it like yourname.com.";
  }
  if ([STORE_ROOT_DOMAIN, "testkart.in"].some((own) => domain === own || domain.endsWith(`.${own}`))) {
    return "Enter a domain you own. Your teachapp.in address is set above.";
  }
  const parts = domain.split(".");
  const twoPartEnding = parts[parts.length - 1].length === 2 && SECOND_LEVEL.has(parts[parts.length - 2]);
  if (twoPartEnding && parts.length < 3) return "That does not look like a domain. Enter it like yourname.co.in.";
  if (parts.length > (twoPartEnding ? 3 : 2)) {
    return `Use your main domain, such as ${parts.slice(twoPartEnding ? -3 : -2).join(".")}. Addresses in front of it cannot be connected.`;
  }
  return null;
}
