const WAPLIFY_CHAT_BASE = "https://app.waplify.io/chat";

function indianChatNumber(mobileNumber: string | null | undefined): string | null {
  if (!mobileNumber) return null;
  let digits = mobileNumber.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? "91"+digits : null;
}

export function buildWaplifyChatUrl(mobileNumber: string | null | undefined): string | null {
  const number = indianChatNumber(mobileNumber);
  return number ? WAPLIFY_CHAT_BASE + "/" + number : null;
}

export function buildWhatsAppWebUrl(mobileNumber: string | null | undefined): string | null {
  if (!mobileNumber || !/^(?:\+)?[\d\s().-]+$/.test(mobileNumber.trim())) return null;
  const number = indianChatNumber(mobileNumber);
  return number ? "https://web.whatsapp.com/send?phone=" + number : null;
}
