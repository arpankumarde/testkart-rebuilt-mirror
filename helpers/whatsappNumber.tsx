/**
 * Students and teachers can keep a separate WhatsApp number next to their mobile number
 * (students.whatsapp_number / teachers.whatsapp_number, 10 digits, optional). WhatsApp goes
 * to it when set, otherwise to the mobile number. No server-only imports: pages use it too.
 */
export const INDIAN_MOBILE_PATTERN = /^[6-9]\d{9}$/;

/** 10 digits for a valid Indian mobile written as 98765 43210, +91..., 91... or 0...; null otherwise. */
export function indianMobileDigits(raw: string | null | undefined): string | null {
  let digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return INDIAN_MOBILE_PATTERN.test(digits) ? digits : null;
}

type WhatsAppContact = { whatsappNumber?: string | null; mobileNumber?: string | null };

/** The 10-digit number WhatsApp reaches: the WhatsApp number when set, else the mobile number. */
export function whatsappDigits(account: WhatsAppContact): string | null {
  return indianMobileDigits(account.whatsappNumber) ?? indianMobileDigits(account.mobileNumber);
}

/** The same number as Waplify wants it: 91XXXXXXXXXX, no plus. */
export function whatsappPhone(account: WhatsAppContact): string | null {
  const digits = whatsappDigits(account);
  return digits ? `91${digits}` : null;
}