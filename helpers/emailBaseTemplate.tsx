// Shared HTML email builder used by every Testkart email - the code-driven
// templates in helpers/emailTemplates.tsx / emailTemplatesExtra.tsx /
// studentTemplateEmails.tsx / consoleTemplateEmails.tsx, the standalone
// OTP/notification emails, and the admin-editable templates still stored in the
// `email_templates` DB table.
//
// One layout, four audiences (options.audience). The shell follows the student
// pages and /app (base.css --sp-*, --fc-*): pine header strip, tinted hero,
// white content card. The audience decides the header link, the footer lines
// and whether the app-download block is appended. options.layout "clean"
// swaps the warm page and tinted hero for a white page and a heading on white
// (used by the autopilot emails):
//
//   student - "My dashboard" link, app-download block, social links
//   teacher - "Teacher console" link, support line, teacher-account note
//   admin   - no header link, automated-notification note
//   neutral - no header link, support line. For mail that can reach anyone:
//             OTPs, contact-form replies, account status.
//
// options.store sends a student email as a teacher's own website instead: the
// store's name, links and support address, and nothing of Testkart's.
//
// Written for Gmail first: table layout, inline styles, no flexbox, no web
// fonts, and nothing that depends on the <style> block surviving.

import { BRAND_LOGO_DARK } from "./brandAssets";
import { STUDENT_DEFAULT_CAMPAIGN, tagEmailLinks, trackedEmailUrl } from "./emailTracking";
import { withStoreLinks, type StoreEmailBrand } from "./storeEmailBrand";

export type EmailAccent = "brand" | "success" | "warning" | "danger" | "info";

/** Palette colours, named after the student page tokens (base.css --sp-*, --fc-*). */
export type EmailTone = "lavender" | "sage" | "mint" | "blue" | "peach" | "butter";

export type EmailAudience = "student" | "teacher" | "admin" | "neutral";

// Brand tokens (mirrors base.css --primary / --secondary in hex, since email
// clients don't reliably support hsl()). Kept for the app-download block that
// withStudentAppPromo appends to a stored classic template.
export const EMAIL_BRAND = {
  primary: "#FF9966",
  // --tk-brand-deep: 7.9:1 under white text, so buttons use it.
  primaryDeep: "#903209",
  secondary: "#14B8A5",
  text: "#2E3138",
  muted: "#676F7E",
  border: "#E5E7EB",
  background: "#F6F7F9",
  surface: "#FFFFFF",
  surfaceMuted: "#F9FAFB",
};

// White wordmark for the dark header strip. A dark strip keeps the logo
// readable when Gmail's dark mode recolours light backgrounds.
const LOGO_ON_DARK_URL = BRAND_LOGO_DARK;

export interface EmailTableRow {
  label: string;
  value: string;
  emphasize?: boolean;
}

export interface BrandedEmailOptions {
  /** Used for <title> and as a fallback preheader. */
  title: string;
  /** Hidden preview text shown next to the subject in inbox lists. */
  preheaderText?: string;
  /** Who it goes to. Decides the header link and the footer. Defaults to "neutral". */
  audience?: EmailAudience;
  /**
   * utm_campaign for every testkart.in link in the email (CTA, header link,
   * logo, links in the body). Student mail falls back to "student_email" when
   * this is left off; other audiences are untagged without it. See
   * helpers/emailTracking.
   */
  campaign?: string;
  /** A short label above the heading, e.g. "Order confirmed". */
  eyebrow?: string;
  /** Picks the tone when none is given. */
  accent?: EmailAccent;
  /** Colours the hero block, the button and the code box. */
  tone?: EmailTone;
  /** Omit for a letter-style email that opens straight into the body. */
  heading?: string;
  subheading?: string;
  /** Pre-built inner HTML (paragraphs, lists, etc.) rendered inside the content card. */
  bodyHtml?: string;
  /** Renders a large centered code box, used for OTP emails. */
  codeBlock?: string;
  /** Renders a simple label/value summary table (order totals, subscription details, etc.). */
  table?: EmailTableRow[];
  ctaLabel?: string;
  ctaUrl?: string;
  /** Button fill. Defaults to the tone, under dark ink; a custom fill gets white text. */
  ctaColor?: string;
  /** Pre-built HTML rendered below the button. */
  afterCtaHtml?: string;
  /** Optional extra line shown in the footer. */
  footerNote?: string;
  /** Deprecated alias for audience: "student". */
  studentAppPromo?: boolean;
  /**
   * "pastel" (default): warm off-white page and a tinted hero. "clean": white
   * page, cool grey hairlines, the heading on white and a solid deep button.
   */
  layout?: "pastel" | "clean";
  /** The TeachApp store the email comes from. Its testkart.in links open the store's own pages. */
  store?: StoreEmailBrand | null;
}

export const escapeEmailHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * For the <title> and the hidden preheader, which are plain text but are often
 * built from a subject line holding a user's name or an item title. Escapes
 * only "<" and ">", so a value a caller already escaped is left as it is
 * (escaped text has neither) while a raw value can no longer open a tag.
 */
const escapeEmailTextTags = (value: string): string =>
  value.replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** "₹499" for whole amounts, "₹499.50" otherwise. */
export const formatEmailRupees = (amount: number): string =>
  `₹${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;

// The server clock is not on Indian time, so every date shown to a user names the zone.
export const formatEmailDate = (date: Date): string =>
  new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);

export const formatEmailDateTime = (date: Date): string =>
  `${new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(date)} IST`;

const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.testkart.mocktest.courses.studynotes";
const PLAY_BADGE_URL =
  "https://cdn.testkart.in/platform/app/google-playstore.png";
const APP_PROMO_MARKER = "<!--tk-app-promo-->";

// The block withStudentAppPromo adds to a stored classic template.
const CLASSIC_APP_PROMO_HTML = `${APP_PROMO_MARKER}
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;background-color:${EMAIL_BRAND.surface};border:1px solid ${EMAIL_BRAND.border};border-radius:12px;">
                <tr>
                  <td style="padding:20px 24px;text-align:center;">
                    <p style="color:${EMAIL_BRAND.text};margin:0 0 6px;font-size:17px;font-weight:700;">Study on the Go.</p>
                    <p style="color:${EMAIL_BRAND.muted};margin:0 0 12px;font-size:14px;line-height:1.5;">Mock tests, notes and progress, all in the Testkart app.</p>
                    <a href="${PLAY_STORE_URL}" style="display:inline-block;text-decoration:none;">
                      <img src="${PLAY_BADGE_URL}" alt="Get it on Google Play" width="150" height="45" style="display:block;width:150px;max-width:100%;height:auto;border:0;">
                    </a>
                    <p style="color:${EMAIL_BRAND.muted};margin:4px 0 0;font-size:12px;">Available on Google Play.</p>
                  </td>
                </tr>
              </table>`;

const FOOTER_CELL_PATTERN = /<td[^>]*border-top:1px solid #E5E7EB;text-align:center;[^>]*>/i;

/**
 * Adds the app-download block to an already-rendered classic email - a stored
 * template with no code version yet, such as the masterclass mails. Returns the
 * HTML unchanged if the block is already there or the footer cell can't be
 * found.
 */
export const withStudentAppPromo = (html: string): string => {
  if (html.includes(APP_PROMO_MARKER)) return html;
  const match = FOOTER_CELL_PATTERN.exec(html);
  if (!match) return html;
  const insertAt = match.index + match[0].length;
  return `${html.slice(0, insertAt)}
              ${CLASSIC_APP_PROMO_HTML}${html.slice(insertAt)}`;
};

// Hex copies of the palette the student pages and /app use (base.css --sp-*,
// --fc-*, --co-*), since email clients don't reliably support hsl() or custom
// properties.
const PAPER = {
  page: "#FCFBF8",
  card: "#FFFFFF",
  panel: "#FAF6F0",
  line: "#E4DFD7",
  ink: "#21283B",
  text: "#3D4351",
  muted: "#555D6D",
  // --fc-panel, the deep pine panel. Dark so the logo survives Gmail's dark mode.
  band: "#1A322F",
  // --fc-panel-ink
  bandInk: "#F9F6F0",
};

type Palette = typeof PAPER;

// The "clean" layout: white page, cool grey panel and hairlines, no warm tones.
const CLEAN: Palette = {
  ...PAPER,
  page: "#FFFFFF",
  panel: "#F6F7F9",
  line: "#E5E7EB",
};

// tint (-tint): hero and code box fill. ink (-ink): label text on the tint.
// fill (-line, or --sp-cta for peach): button fill and code box border, under
// PAPER.ink text.
const TONES: Record<EmailTone, { tint: string; ink: string; fill: string }> = {
  lavender: { tint: "#E9E3F7", ink: "#433465", fill: "#C6BDDB" },
  sage: { tint: "#E0ECDA", ink: "#294224", fill: "#BDCFB4" },
  mint: { tint: "#CDEEDF", ink: "#194838", fill: "#89BDA9" },
  blue: { tint: "#D2E6F9", ink: "#1E426B", fill: "#B3CCE6" },
  peach: { tint: "#FFDDC7", ink: "#7C2F0E", fill: "#FDBA91" },
  butter: { tint: "#FCEDC5", ink: "#573A0F", fill: "#E4CD95" },
};

// Lavender is the palette's default accent. It has no red: problems use peach.
const ACCENT_TONES: Record<EmailAccent, EmailTone> = {
  brand: "lavender",
  success: "sage",
  warning: "butter",
  danger: "peach",
  info: "blue",
};

// Gmail does not load web fonts, so this falls through to Roboto or Segoe UI there.
const FONT = "'Plus Jakarta Sans','Segoe UI',Roboto,Helvetica,Arial,sans-serif";

// Progressive only: Gmail drops the whole <style> block in some accounts, and
// the layout holds without it.
const MOBILE_CSS = `
  @media only screen and (max-width:600px) {
    .tk-outer { padding:12px 8px 24px !important; }
    .tk-band { padding:14px 20px !important; }
    .tk-hero { padding:22px 20px 24px !important; }
    .tk-body { padding:22px 20px 28px !important; }
    .tk-hero.tk-clean { padding:24px 20px 0 !important; }
    .tk-body.tk-clean { padding-top:16px !important; }
    .tk-h1 { font-size:24px !important; }
    .tk-btn { width:100% !important; }
    .tk-btn a { display:block !important; text-align:center !important; }
    .tk-code { font-size:30px !important; letter-spacing:6px !important; }
  }`;

const appPromoHtml = (p: Palette) => `${APP_PROMO_MARKER}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${p.card}" style="background-color:${p.card};border:1px solid ${p.line};border-radius:14px;border-collapse:separate;">
              <tr>
                <td valign="middle" style="padding:14px 8px 14px 20px;font-family:${FONT};">
                  <p style="margin:0;font-size:15px;line-height:1.35;font-weight:700;color:${p.ink};">Study on the go</p>
                  <p style="margin:2px 0 0;font-size:13px;line-height:1.45;color:${p.muted};">Tests, notes and results in the Testkart app.</p>
                </td>
                <td valign="middle" align="right" width="148" style="padding:12px 14px 12px 0;">
                  <a href="${PLAY_STORE_URL}" style="text-decoration:none;"><img src="${PLAY_BADGE_URL}" alt="Get it on Google Play" width="130" height="39" style="display:block;width:130px;height:auto;border:0;"></a>
                </td>
              </tr>
            </table>`;

const renderPanelTable = (rows: EmailTableRow[] | undefined, p: Palette = PAPER): string => {
  if (!rows || rows.length === 0) return "";
  const rowsHtml = rows
    .map((row, index) => {
      const divider = index > 0 ? `border-top:1px solid ${p.line};` : "";
      return `
                  <tr>
                    <td valign="top" style="padding:12px 16px;${divider}font-family:${FONT};font-size:14px;line-height:1.45;color:${p.muted};">${row.label}</td>
                    <td valign="top" align="right" style="padding:12px 16px;${divider}font-family:${FONT};text-align:right;font-size:${row.emphasize ? "16px" : "14px"};line-height:1.45;font-weight:${row.emphasize ? "800" : "600"};color:${p.ink};">${row.value}</td>
                  </tr>`;
    })
    .join("");

  return `
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${p.panel}" style="margin:20px 0 0;background-color:${p.panel};border:1px solid ${p.line};border-radius:12px;border-collapse:separate;">${rowsHtml}
                </table>`;
};

export const emailTableRows = (rows: EmailTableRow[] | undefined): string => renderPanelTable(rows);

/** The header link, per audience. Admin and neutral mail carries none. */
const BAND_LINKS: Record<EmailAudience, { label: string; url: string } | null> = {
  student: { label: "My dashboard", url: "https://testkart.in/student/dashboard" },
  teacher: { label: "Teacher console", url: "https://testkart.in/teacher/dashboard" },
  admin: null,
  neutral: null,
};

const footerLink = (label: string, url: string) =>
  `<a href="${url}" style="color:${PAPER.muted};text-decoration:underline;">${label}</a>`;

// Footer text only uses ink and muted, which both palettes share.
const SUPPORT_LINE = `<p style="margin:0;font-size:13px;line-height:1.6;color:${PAPER.muted};">Need help? Write to <a href="mailto:support@testkart.in" style="color:${PAPER.ink};font-weight:600;text-decoration:underline;">support@testkart.in</a></p>`;

const SOCIAL_LINE = `<p style="margin:8px 0 0;font-size:12px;line-height:1.6;color:${PAPER.muted};">${footerLink("Instagram", "https://www.instagram.com/testkart")} &nbsp;&middot;&nbsp; ${footerLink("Telegram", "https://t.me/testkart_in")} &nbsp;&middot;&nbsp; ${footerLink("X", "https://x.com/testkart_in")} &nbsp;&middot;&nbsp; ${footerLink("LinkedIn", "https://www.linkedin.com/company/testkart")}</p>`;

const audienceFooterHtml = (audience: EmailAudience): string => {
  if (audience === "student") return `${SUPPORT_LINE}${SOCIAL_LINE}`;
  if (audience === "teacher")
    return `${SUPPORT_LINE}
              <p style="margin:8px 0 0;font-size:12px;line-height:1.6;color:${PAPER.muted};">You are getting this because you have a teacher account on Testkart.</p>`;
  if (audience === "admin")
    return `<p style="margin:0;font-size:13px;line-height:1.6;color:${PAPER.muted};">Automated notification from the Testkart platform.</p>`;
  return SUPPORT_LINE;
};

const storeFooterHtml = (store: StoreEmailBrand): string => {
  const email = escapeEmailHtml(store.supportEmail);
  return `<p style="margin:0;font-size:13px;line-height:1.6;color:${PAPER.muted};">Need help? Write to <a href="mailto:${email}" style="color:${PAPER.ink};font-weight:600;text-decoration:underline;">${email}</a></p>`;
};

/** Tags the href when the email carries a campaign, then escapes it for the attribute. */
const emailHref = (url: string, campaign: string | undefined, content: string): string =>
  escapeEmailHtml(campaign ? trackedEmailUrl(url, campaign, content) : url);

export const getBrandedEmailHtml = (options: BrandedEmailOptions): string => {
  const audience: EmailAudience =
    options.audience ?? (options.studentAppPromo ? "student" : "neutral");
  const campaign =
    options.campaign ?? (audience === "student" ? STUDENT_DEFAULT_CAMPAIGN : undefined);
  const store = options.store ?? null;
  const href = (url: string, content: string) => emailHref(withStoreLinks(url, store), campaign, content);
  const tagBody = (html: string) => {
    const linked = withStoreLinks(html, store);
    return campaign ? tagEmailLinks(linked, campaign) : linked;
  };
  const tone = TONES[options.tone ?? ACCENT_TONES[options.accent ?? "brand"]];
  const preheader = escapeEmailTextTags(options.preheaderText ?? options.subheading ?? options.title);
  const titleText = escapeEmailTextTags(options.title);
  const bandLink = store && audience === "student" ? { ...BAND_LINKS.student!, label: "My learning" } : BAND_LINKS[audience];
  const clean = options.layout === "clean";
  const p = clean ? CLEAN : PAPER;
  const ctaFill = options.ctaColor ?? (clean ? tone.ink : tone.fill);
  const ctaInk = options.ctaColor || clean ? "#ffffff" : p.ink;

  const eyebrowHtml = options.eyebrow
    ? `
              <p style="margin:0 0 10px;font-size:12px;line-height:16px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${tone.ink};">${options.eyebrow}</p>`
    : "";

  const headingHtml = options.heading
    ? `
              <h1 class="tk-h1" style="margin:0;font-family:${FONT};font-size:28px;line-height:1.2;font-weight:800;letter-spacing:-0.02em;color:${PAPER.ink};">${options.heading}</h1>`
    : "";

  const subheadingHtml = options.subheading
    ? `
              <p style="margin:8px 0 0;font-size:15px;line-height:1.5;color:${PAPER.text};">${options.subheading}</p>`
    : "";

  // Pastel: the hero carries the email's colour, so one glance tells an order
  // from a live test from a problem. Clean: the heading sits on the white card.
  const hasHero = Boolean(eyebrowHtml || headingHtml || subheadingHtml);
  const heroHtml = !hasHero
    ? ""
    : clean
      ? `
          <tr>
            <td class="tk-hero tk-clean" bgcolor="${p.card}" style="background-color:${p.card};border-left:1px solid ${p.line};border-right:1px solid ${p.line};padding:32px 32px 0;font-family:${FONT};text-align:left;">${eyebrowHtml}${headingHtml}${subheadingHtml}
            </td>
          </tr>`
      : `
          <tr>
            <td class="tk-hero" bgcolor="${tone.tint}" style="background-color:${tone.tint};border-left:1px solid ${tone.tint};border-right:1px solid ${tone.tint};padding:28px 32px 30px;font-family:${FONT};text-align:left;">${eyebrowHtml}${headingHtml}${subheadingHtml}
            </td>
          </tr>`;
  const bodyPadding = clean && hasHero ? "20px 32px 34px" : "28px 32px 34px";

  const bodyHtml = options.bodyHtml
    ? `
                <div style="margin:0;font-size:16px;line-height:1.6;color:${PAPER.text};">${tagBody(options.bodyHtml)}</div>`
    : "";

  const codeBlockHtml = options.codeBlock
    ? `
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${tone.tint}" style="margin:20px 0 0;background-color:${tone.tint};border:1px solid ${tone.fill};border-radius:14px;border-collapse:separate;">
                  <tr>
                    <td align="center" style="padding:20px 12px;"><span class="tk-code" style="font-family:${FONT};font-size:34px;line-height:1.2;font-weight:800;letter-spacing:8px;color:${PAPER.ink};">${options.codeBlock}</span></td>
                  </tr>
                </table>`
    : "";

  const ctaHtml =
    options.ctaLabel && options.ctaUrl
      ? `
                <table role="presentation" class="tk-btn" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 0;border-collapse:separate;">
                  <tr>
                    <td align="center" bgcolor="${ctaFill}" style="background-color:${ctaFill};border-radius:999px;"><a href="${href(options.ctaUrl, "cta")}" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:700;color:${ctaInk};text-decoration:none;border-radius:999px;">${options.ctaLabel}</a></td>
                  </tr>
                </table>`
      : "";

  const afterCtaHtml = options.afterCtaHtml
    ? `
                <div style="margin:24px 0 0;font-size:14px;line-height:1.6;color:${PAPER.muted};">${tagBody(options.afterCtaHtml)}</div>`
    : "";

  const footerNoteHtml = options.footerNote
    ? `
              <p style="margin:8px 0 0;font-size:12px;line-height:1.6;color:${PAPER.muted};">${options.footerNote}</p>`
    : "";

  const bandLinkHtml = bandLink
    ? `
                  <td valign="middle" align="right" style="font-family:${FONT};font-size:13px;line-height:18px;font-weight:600;text-align:right;"><a href="${href(bandLink.url, "header")}" style="color:${PAPER.bandInk};text-decoration:underline;">${bandLink.label}</a></td>`
    : "";

  const brandHtml = store
    ? `<a href="${href("https://testkart.in", "logo")}" style="font-family:${FONT};font-size:18px;line-height:26px;font-weight:800;color:${PAPER.bandInk};text-decoration:none;">${escapeEmailHtml(store.name)}</a>`
    : `<a href="${href("https://testkart.in/", "logo")}" style="text-decoration:none;"><img src="${LOGO_ON_DARK_URL}" alt="Testkart" width="94" height="26" style="display:block;width:94px;height:26px;border:0;"></a>`;

  const appPromoRowHtml =
    audience === "student" && !store
      ? `
          <tr>
            <td style="padding:16px 0 0;">
              ${appPromoHtml(p)}
            </td>
          </tr>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${titleText}</title>
<style>${MOBILE_CSS}
</style>
</head>
<body style="margin:0;padding:0;background-color:${p.page};">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;color:${p.page};">${preheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${p.page}" style="background-color:${p.page};">
    <tr>
      <td class="tk-outer" align="center" style="padding:28px 12px 36px;">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;">
          <tr>
            <td class="tk-band" bgcolor="${PAPER.band}" style="background-color:${PAPER.band};border-radius:18px 18px 0 0;padding:16px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td valign="middle" align="left">${brandHtml}</td>${bandLinkHtml}
                </tr>
              </table>
            </td>
          </tr>${heroHtml}
          <tr>
            <td class="tk-body${clean ? " tk-clean" : ""}" bgcolor="${p.card}" style="background-color:${p.card};border:1px solid ${p.line};border-top:0;border-radius:0 0 18px 18px;padding:${bodyPadding};font-family:${FONT};text-align:left;">${bodyHtml}${codeBlockHtml}${renderPanelTable(options.table, p)}${ctaHtml}${afterCtaHtml}
            </td>
          </tr>${appPromoRowHtml}
          <tr>
            <td align="center" style="padding:20px 16px 0;font-family:${FONT};text-align:center;">
              ${store ? storeFooterHtml(store) : audienceFooterHtml(audience)}${footerNoteHtml}
              <p style="margin:8px 0 0;font-size:12px;line-height:1.6;color:${PAPER.muted};">${store ? `${escapeEmailHtml(store.name)} &middot; ${store.host}` : "Testkart &middot; testkart.in"}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};
