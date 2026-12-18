import { escapeEmailHtml, getBrandedEmailHtml } from "./emailBaseTemplate";
import { sendEmail, type SendEmailResult } from "./sendEmail";
import { SITE_ORIGIN } from "./shareLinks";
import { storeHost } from "./storeRules";

type DomainDownEmail = {
  teacherName: string;
  domain: string;
  handle: string;
  subdomainEnabled: boolean;
  /** What the last check found wrong, ready to show. */
  problem: string | null;
};

export function renderStoreDomainDownEmail({ teacherName, domain, handle, subdomainEnabled, problem }: DomainDownEmail) {
  const host = storeHost(handle);
  const url = `${SITE_ORIGIN}/teacher/website/domain`;
  const subject = `${domain} has stopped working`;
  const paragraphs = [
    `Hi ${teacherName || "there"},`,
    `Your website has not opened at www.${domain} since at least yesterday.`,
    subdomainEnabled
      ? `Students can still reach it at ${host}, so share that link for now.`
      : `Your ${host} address is switched off, so visitors there go to your Testkart profile. Switch it on in TeachApp, under Overview, to open your website again.`,
    ...(problem ? [`What our last check found: ${problem}`] : []),
    "First check that the domain has not expired where you bought it. Then compare its Cloudflare records with the ones in TeachApp, under Domain, and press Check now. Your domain takes over again once the check passes.",
  ];
  return {
    subject,
    html: getBrandedEmailHtml({
      title: subject,
      preheaderText: `Your website does not open at www.${domain}`,
      audience: "teacher",
      accent: "warning",
      heading: "Your domain has stopped working",
      bodyHtml: paragraphs
        .map((text, index) => `<p style="margin:${index ? "12px" : "0"} 0 0">${escapeEmailHtml(text)}</p>`)
        .join(""),
      ctaLabel: "Open TeachApp",
      ctaUrl: url,
    }),
    text: `${paragraphs.join("\n\n")}\n\nOpen TeachApp: ${url}`,
  };
}

export const sendStoreDomainDownEmail = ({
  to,
  idempotencyKey,
  ...details
}: DomainDownEmail & { to: string; idempotencyKey: string }): Promise<SendEmailResult> =>
  sendEmail({ to, idempotencyKey, ...renderStoreDomainDownEmail(details) });