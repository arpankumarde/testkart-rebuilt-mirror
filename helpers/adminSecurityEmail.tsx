import { BRAND_LOGO_DARK, BRAND_LOGO_LIGHT } from "./brandAssets";
import { escapeEmailHtml as esc } from "./emailBaseTemplate";
import { sendEmail, type SendEmailResult } from "./sendEmail";

/**
 * Security emails to an admin: sign-in alert, password reset link and password
 * changed. A white page with the logo above one outlined card, not
 * emailBaseTemplate. All go from the security address, and replies reach
 * SECURITY_REPLY_TO, which the copy does not print.
 *
 * Dark mode: Apple Mail and Outlook take the dark colours and dark logo from the
 * style blocks. Gmail ignores those and recolours the page itself, so the light
 * logo sits on a white gradient, which Gmail leaves alone.
 */

const SECURITY_FROM = "security@mail.testkart.in";
export const SECURITY_REPLY_TO = "arpan+security@testkart.in";

const COLOR = {
  ink: "#1F2328",
  text: "#3D4351",
  muted: "#5B626C",
  rule: "#DFE2E7",
  panel: "#F6F7F9",
  note: "#FFF3EA",
  noteRule: "#F3CDB2",
  noteInk: "#552107",
  // The site's peach button: --sp-cta, --sp-cta-ink and --sp-peach-edge in base.css.
  button: "#FDBA91",
  buttonInk: "#21283B",
  buttonEdge: "#D86931",
};
const FONT = "'Plus Jakarta Sans','Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const DARK_RULES: [selector: string, rule: string][] = [
  [".sx-page", "background-color:#111418 !important;"],
  [".sx-card", "background-color:#1A1E24 !important;border-color:#363C46 !important;"],
  [".sx-panel", "background-color:#232830 !important;border-color:#363C46 !important;"],
  [".sx-row", "border-color:#363C46 !important;"],
  [".sx-note", "background-color:#3A2519 !important;border-color:#7A4A2C !important;"],
  [".sx-ink", "color:#F4F5F7 !important;"],
  [".sx-text", "color:#D3D7DE !important;"],
  [".sx-muted", "color:#AEB5C0 !important;"],
  [".sx-note-ink", "color:#FFDCC4 !important;"],
  [".sx-btn", "background-color:#FDBA91 !important;border-color:#D86931 !important;color:#21283B !important;"],
  [".sx-logo-light", "display:none !important;"],
  [".sx-logo-dark", "display:block !important;max-height:none !important;overflow:visible !important;"],
];
const APPLE_DARK = DARK_RULES.map(([selector, rule]) => `${selector}{${rule}}`).join("");
const OUTLOOK_DARK = DARK_RULES.map(([selector, rule]) => `[data-ogsc] ${selector},[data-ogsb] ${selector}{${rule}}`).join("");

export type AdminSecurityEmail = {
  subject: string;
  preheader: string;
  heading: string;
  /** Plain text throughout; escaped when the HTML is built. */
  name: string;
  paragraphs: string[];
  details?: { label: string; value: string }[];
  cta?: { label: string; url: string };
  /** What to do when the admin does not recognise this. An ask to reply follows it. */
  warning: string;
};

const WARNING_TITLE = "Not you, or something looks wrong?";
const REPLY_ASK = "Then reply to this email and tell us.";

const paragraph = (value: string) =>
  `<p class="sx-text" style="margin:0 0 12px;font-family:${FONT};font-size:16px;line-height:26px;color:${COLOR.text};">${esc(value)}</p>`;

const detailsTable = (details: { label: string; value: string }[]) =>
  `<table role="presentation" class="sx-panel" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 0;background-color:${COLOR.panel};border:1px solid ${COLOR.rule};border-radius:12px;border-collapse:separate;">${details
    .map(({ label, value }, index) => {
      const divider = index > 0 ? `border-top:1px solid ${COLOR.rule};` : "";
      return `<tr><td class="sx-row sx-muted" valign="top" style="${divider}padding:12px 8px 12px 16px;font-family:${FONT};font-size:14px;line-height:21px;color:${COLOR.muted};white-space:nowrap;">${esc(label)}</td><td class="sx-row sx-ink" valign="top" align="right" style="${divider}padding:12px 16px 12px 8px;font-family:${FONT};font-size:14px;line-height:21px;font-weight:600;color:${COLOR.ink};text-align:right;word-break:break-word;">${esc(value)}</td></tr>`;
    })
    .join("")}</table>`;

// Outlook desktop draws the VML shape; every other client gets the plain link.
// The raised edge is a border, since Gmail drops box-shadow.
const button = (label: string, url: string) => {
  const text = esc(label);
  const href = esc(url);
  const width = Math.max(200, label.length * 10 + 64);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0;"><tr><td align="center">
<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" style="height:50px;v-text-anchor:middle;width:${width}px;" arcsize="36%" strokecolor="${COLOR.buttonEdge}" strokeweight="1.5px" fillcolor="${COLOR.button}"><w:anchorlock/><center style="color:${COLOR.buttonInk};font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">${text}</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><a class="sx-btn" href="${href}" target="_blank" style="display:inline-block;padding:13px 30px;font-family:${FONT};font-size:17px;line-height:22px;font-weight:700;color:${COLOR.buttonInk};text-align:center;text-decoration:none;border:1.5px solid ${COLOR.buttonEdge};border-bottom-width:4px;border-radius:18px;background-color:${COLOR.button};">${text}</a><!--<![endif]-->
</td></tr></table>`;
};

const logo = (src: string) =>
  `<img src="${src}" alt="Testkart" width="152" height="42" style="display:block;width:152px;height:42px;border:0;font-family:${FONT};font-size:22px;font-weight:700;">`;

export function renderAdminSecurityEmail(email: AdminSecurityEmail): { subject: string; html: string; text: string } {
  const details = email.details ?? [];

  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(email.subject)}</title>
<style>@media only screen and (max-width:480px){.sx-card{padding:24px 18px !important;}.sx-h1{font-size:22px !important;line-height:29px !important;}}</style>
<style>:root{color-scheme:light dark;supported-color-schemes:light dark;}@media (prefers-color-scheme:dark){${APPLE_DARK}}</style>
<style>${OUTLOOK_DARK}</style>
</head>
<body class="sx-page" style="margin:0;padding:0;background-color:#ffffff;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;opacity:0;">${esc(email.preheader)}${"&#847;&zwnj;&nbsp;".repeat(80)}</div>
<table role="presentation" class="sx-page" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff;"><tr><td align="center" style="padding:32px 12px 36px;">
<!--[if mso]><table role="presentation" width="540" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px;">
<tr><td align="center" style="padding:0 0 22px;">
<table role="presentation" class="sx-logo-light" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:6px 14px;border-radius:12px;background-image:linear-gradient(#ffffff,#ffffff);">${logo(BRAND_LOGO_LIGHT)}</td></tr></table>
<!--[if !mso]><!--><div class="sx-logo-dark" style="display:none;max-height:0;overflow:hidden;"><table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:6px 14px;">${logo(BRAND_LOGO_DARK)}</td></tr></table></div><!--<![endif]-->
</td></tr>
<tr><td class="sx-card" style="padding:32px;background-color:#ffffff;border:1px solid ${COLOR.rule};border-radius:18px;text-align:left;">
<h1 class="sx-h1 sx-ink" style="margin:0 0 16px;font-family:${FONT};font-size:25px;line-height:32px;font-weight:800;letter-spacing:-0.3px;color:${COLOR.ink};">${esc(email.heading)}</h1>
${paragraph(`Hi ${email.name},`)}
${email.paragraphs.map(paragraph).join("\n")}
${details.length ? detailsTable(details) : ""}
${email.cta ? button(email.cta.label, email.cta.url) : ""}
<table role="presentation" class="sx-note" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0;background-color:${COLOR.note};border:1px solid ${COLOR.noteRule};border-radius:12px;border-collapse:separate;"><tr><td class="sx-note-ink" style="padding:16px 18px;font-family:${FONT};font-size:15px;line-height:23px;color:${COLOR.noteInk};"><strong style="font-weight:700;">${WARNING_TITLE}</strong><br>${esc(email.warning)} ${REPLY_ASK}</td></tr></table>
</td></tr>
<tr><td class="sx-muted" align="center" style="padding:20px 12px 0;font-family:${FONT};font-size:13px;line-height:20px;color:${COLOR.muted};">Testkart Security<br>You are getting this because you have a Testkart admin account.</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>`;

  const text = [
    `Hi ${email.name},`,
    ...email.paragraphs,
    details.map(({ label, value }) => `${label}: ${value}`).join("\n"),
    email.cta ? `${email.cta.label}: ${email.cta.url}` : "",
    `${WARNING_TITLE} ${email.warning} ${REPLY_ASK}`,
    "Testkart Security",
  ]
    .filter(Boolean)
    .join("\n\n");

  return { subject: email.subject, html, text };
}

export const sendAdminSecurityEmail = (
  to: string,
  category: "admin_login_alert" | "admin_password_reset" | "admin_password_changed",
  email: AdminSecurityEmail
): Promise<SendEmailResult> =>
  sendEmail({
    to,
    ...renderAdminSecurityEmail(email),
    fromName: "Testkart Security",
    fromAddress: SECURITY_FROM,
    replyTo: SECURITY_REPLY_TO,
    tags: [{ name: "category", value: category }],
  });