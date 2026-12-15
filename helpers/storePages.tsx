import { z } from "zod";

/*
 * Rules for the contact details and legal pages of teacher websites. Client-safe, so the form and
 * the server agree. TeachApp reads both straight from the database: the contact details from
 * stores.settings.contact (its lib/store-resolve.ts) and the pages from store_policies (its
 * lib/policies.ts). Change a field or an address on both sides together.
 */

export const FIXED_STORE_PAGES = ["terms", "privacy", "refunds"] as const;
export type FixedStorePage = (typeof FIXED_STORE_PAGES)[number];

export const FIXED_PAGE_TITLES: Record<FixedStorePage, string> = {
  terms: "Terms of use",
  privacy: "Privacy policy",
  refunds: "Refund policy",
};

export const isFixedStorePage = (kind: string): kind is FixedStorePage =>
  (FIXED_STORE_PAGES as readonly string[]).includes(kind);

export const MAX_OWN_PAGES = 10;
export const MAX_PAGE_LENGTH = 60_000;

/** The page's address on the website. */
export const storePagePath = (kind: string) => (isFixedStorePage(kind) ? `/${kind}` : `/legal/${kind}`);

const text = (max: number, label: string) => z.string().trim().max(max, `${label} is too long.`);
const email = z.union([z.literal(""), z.string().trim().email("Enter a valid email address.").max(254, "Enter a valid email address.")]);
const phone = z
  .string()
  .trim()
  .refine((value) => value === "" || (/^\+?[\d\s()-]+$/.test(value) && /^\d{7,15}$/.test(value.replace(/\D/g, ""))), "Enter a valid phone number.");

/** Every field is a string; an empty one is left out of the website. */
export const storeContactSchema = z.object({
  supportEmail: email,
  supportPhone: phone,
  supportWhatsapp: phone,
  supportHours: text(120, "Support hours"),
  businessName: text(150, "The business name"),
  address: text(400, "The address"),
  city: text(100, "City and state"),
  grievanceName: text(100, "The name"),
  grievanceRole: text(100, "The role"),
  grievanceEmail: email,
  grievancePhone: phone,
});

export type StoreContact = z.infer<typeof storeContactSchema>;

export const EMPTY_STORE_CONTACT: StoreContact = {
  supportEmail: "",
  supportPhone: "",
  supportWhatsapp: "",
  supportHours: "",
  businessName: "",
  address: "",
  city: "",
  grievanceName: "",
  grievanceRole: "",
  grievanceEmail: "",
  grievancePhone: "",
};

/** What must be filled in before a legal page can be published. Empty when nothing is missing. */
export function missingForPublishing(contact: StoreContact): string[] {
  return [
    contact.grievanceName ? null : "the grievance officer's name",
    contact.grievanceEmail || contact.grievancePhone ? null : "the grievance officer's email or phone",
    contact.address ? null : "your business address",
  ].filter((item): item is string => item !== null);
}

export const listInWords = (items: string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

const PLACEHOLDERS = [
  "[Business name]",
  "[Store name]",
  "[Grievance officer name]",
  "[Grievance officer email]",
  "[Grievance officer phone]",
  "[Business address]",
  "[City, State]",
];

export const placeholdersLeft = (html: string) => PLACEHOLDERS.filter((placeholder) => html.includes(placeholder));

const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Fills the template placeholders the teacher has details for and leaves the rest. When the officer
 * has only an email or only a phone, the line for the other one is dropped.
 */
export function fillStorePage(html: string, contact: StoreContact, storeName: string): string {
  let filled = html;
  if (contact.grievanceEmail && !contact.grievancePhone) {
    filled = filled.replace(/Phone: \[Grievance officer phone\]<br\s*\/?>/g, "");
  } else if (contact.grievancePhone && !contact.grievanceEmail) {
    filled = filled.replace(/Email: \[Grievance officer email\]<br\s*\/?>/g, "");
  }
  const values: Record<string, string> = {
    "[Business name]": contact.businessName,
    "[Store name]": storeName,
    "[Grievance officer name]": [contact.grievanceName, contact.grievanceName && contact.grievanceRole].filter(Boolean).join(", "),
    "[Grievance officer email]": contact.grievanceEmail,
    "[Grievance officer phone]": contact.grievancePhone,
    "[Business address]": contact.address,
    "[City, State]": contact.city,
  };
  for (const [placeholder, value] of Object.entries(values)) {
    if (value) filled = filled.split(placeholder).join(escapeHtml(value).replace(/\s*\r?\n\s*/g, "<br>"));
  }
  return filled;
}

export const hasPageText = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").trim().length > 0;

/** The address for a page the teacher names, made from its title and unlike any already used. */
export function ownPageKind(title: string, taken: string[]): string {
  const base =
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 50)
      .replace(/^-+|-+$/g, "") || "page";
  const used = new Set<string>([...taken, ...FIXED_STORE_PAGES, "new"]);
  let kind = base;
  for (let n = 2; used.has(kind); n++) kind = `${base}-${n}`;
  return kind;
}
