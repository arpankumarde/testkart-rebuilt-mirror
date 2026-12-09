import * as mailcheckerModule from "mailchecker";
import { disposableEmailBlocklistSet } from "disposable-email-domains-js";

/*
 * New accounts cannot use throwaway email domains: the union of mailchecker's list and the
 * disposable-email-domains community list (disposable-email-domains-js), plus EXTRA_BLOCKED_DOMAINS for any
 * both miss. A domain matches itself and its subdomains. Existing accounts on such domains keep signing in;
 * only account creation is refused: early at the OTP sends, and in insertAccount for every other path.
 * mailchecker is CommonJS that assigns an object literal to module.exports, so Node's ESM loader exposes it
 * only as `default`; the type declarations list named exports, hence the cast.
 */

type MailChecker = { blacklist: () => Set<string> };

const mailchecker = ((mailcheckerModule as unknown as { default?: MailChecker }).default ??
  (mailcheckerModule as unknown as MailChecker));

const EXTRA_BLOCKED_DOMAINS = ["euploading.com", "pok.email", "fextemp.com", "minuteinbox.com"];

const blocked: Set<string> = mailchecker.blacklist();
for (const domain of disposableEmailBlocklistSet()) blocked.add(domain);
for (const domain of EXTRA_BLOCKED_DOMAINS) blocked.add(domain);

export const DISPOSABLE_EMAIL_MESSAGE =
  "Temporary or disposable email addresses cannot be used to create a Testkart account. Please use your regular email address.";

export function isDisposableEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const at = email.lastIndexOf("@");
  if (at < 0) return false;
  let domain = email.slice(at + 1).trim().toLowerCase().replace(/\.$/, "");
  while (domain) {
    if (blocked.has(domain)) return true;
    const dot = domain.indexOf(".");
    if (dot < 0) return false;
    domain = domain.slice(dot + 1);
  }
  return false;
}

export class DisposableEmailError extends Error {
  constructor() {
    super(DISPOSABLE_EMAIL_MESSAGE);
    this.name = "DisposableEmailError";
  }
}
