import { z } from "zod";
import type { StorePostType } from "./storePosts";

/*
 * How a teacher's website presents its content: the layout of its posts, its menu and its footer.
 * Client-safe, so the editor, its preview and the server agree. Saved in stores.branding as postLayout,
 * nav and footer, and read by TeachApp's lib/appearance.ts, which arranges links by the same rules;
 * change both sides together.
 */

export const POST_LAYOUTS = ["list", "cards", "simple"] as const;
export type PostLayout = (typeof POST_LAYOUTS)[number];
export const DEFAULT_POST_LAYOUT: PostLayout = "list";

export const MAX_LINK_LABEL = 40;
export const MAX_LINKS = 60;
export const MAX_OWN_LINKS = 10;

/** auto: only while there is something behind it. always: also when its page is empty. */
export const LINK_SHOWS = ["auto", "always", "hidden"] as const;
export type LinkShow = (typeof LINK_SHOWS)[number];

const OWN_LINK = "link:";
export const isOwnLink = (id: string) => id.startsWith(OWN_LINK);
export const newOwnLinkId = () => `${OWN_LINK}${Math.random().toString(36).slice(2, 10).padEnd(8, "0")}`;

/** A page of this website, such as /courses, or a full https address. */
export function isLinkAddress(href: string): boolean {
  if (/^\/(?![/\\])[^\s\\]*$/.test(href)) return true;
  try {
    return new URL(href).protocol === "https:";
  } catch {
    return false;
  }
}

const linkSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9:-]{1,80}$/),
    /** Left out, the link keeps its usual name. */
    label: z.string().trim().min(1, "Give every link a name.").max(MAX_LINK_LABEL, `Use link names of up to ${MAX_LINK_LABEL} characters.`).optional(),
    show: z.enum(LINK_SHOWS),
    /** Only on links the teacher added. */
    href: z.string().trim().max(500).optional(),
  })
  .superRefine((link, context) => {
    if (!isOwnLink(link.id)) return;
    if (!link.label) context.addIssue({ code: z.ZodIssueCode.custom, message: "Give every link a name." });
    if (!link.href || !isLinkAddress(link.href)) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Start each link with https:// or, for a page of your website, with /." });
    }
  });

const linksSchema = z
  .array(linkSchema)
  .max(MAX_LINKS)
  .superRefine((links, context) => {
    if (new Set(links.map((link) => link.id)).size !== links.length) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "The same link is there twice." });
    }
    if (links.filter((link) => isOwnLink(link.id)).length > MAX_OWN_LINKS) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: `You can add up to ${MAX_OWN_LINKS} links of your own.` });
    }
  });

export const FOOTER_COLUMNS = ["browse", "account", "info"] as const;
export type FooterColumnId = (typeof FOOTER_COLUMNS)[number];
export const FOOTER_COLUMN_TITLES: Record<FooterColumnId, string> = { browse: "Browse", account: "Your account", info: "Information" };

export const navSchema = z.object({
  items: linksSchema,
  /** The link the website opens on, or null for its home page. */
  home: z.string().regex(/^[a-z0-9:-]{1,80}$/).nullable(),
});

export const footerSchema = z.object({
  columns: z
    .array(
      z.object({
        id: z.enum(FOOTER_COLUMNS),
        title: z.string().trim().min(1).max(MAX_LINK_LABEL).optional(),
        hidden: z.boolean(),
        items: linksSchema,
      })
    )
    .max(FOOTER_COLUMNS.length)
    .refine((columns) => new Set(columns.map((column) => column.id)).size === columns.length, "The same column is there twice."),
  showTagline: z.boolean(),
  showSocials: z.boolean(),
});

export const appearanceSchema = z.object({
  postLayout: z.enum(POST_LAYOUTS).optional(),
  nav: navSchema.optional(),
  footer: footerSchema.optional(),
});

export type SavedLink = z.infer<typeof linkSchema>;
export type StoreNav = z.infer<typeof navSchema>;
export type StoreFooter = z.infer<typeof footerSchema>;
export type AppearanceInput = z.infer<typeof appearanceSchema>;
export type StoreAppearance = { postLayout: PostLayout; nav: StoreNav | null; footer: StoreFooter | null };

/** What is in stores.branding. A part that was never saved, or cannot be read, counts as not chosen. */
export function savedAppearance(branding: unknown): StoreAppearance {
  const raw = (branding ?? {}) as Record<string, unknown>;
  const layout = z.enum(POST_LAYOUTS).safeParse(raw.postLayout);
  const nav = navSchema.safeParse(raw.nav);
  const footer = footerSchema.safeParse(raw.footer);
  return {
    postLayout: layout.success ? layout.data : DEFAULT_POST_LAYOUT,
    nav: nav.success ? nav.data : null,
    footer: footer.success ? footer.data : null,
  };
}

/**
 * The saved menu and footer after a content type moved to a new slug, so its link keeps its place and name.
 * A link left over from an earlier type at the new slug goes, as the same link cannot be there twice.
 */
export function moveTypeLinks(branding: unknown, from: string, to: string): Pick<AppearanceInput, "nav" | "footer"> {
  const { nav, footer } = savedAppearance(branding);
  const [oldId, newId] = [`type:${from}`, `type:${to}`];
  const move = (links: SavedLink[]) =>
    links.some((link) => link.id === oldId)
      ? links.filter((link) => link.id !== newId).map((link) => (link.id === oldId ? { ...link, id: newId } : link))
      : links;
  return {
    ...(nav && { nav: { items: move(nav.items), home: nav.home === oldId ? newId : nav.home } }),
    ...(footer && { footer: { ...footer, columns: footer.columns.map((column) => ({ ...column, items: move(column.items) })) } }),
  };
}

/** A page the menu or footer can link to. */
export type Destination = {
  id: string;
  label: string;
  href: string;
  hasContent: boolean;
  /** Shown until the teacher says otherwise. */
  byDefault: boolean;
};

/** What the website has to show, by the id of the link. */
export type StoreContents = {
  sections: Record<
    "courses" | "test-series" | "study-notes" | "bundles" | "live-courses" | "one-on-one" | "free" | "events",
    boolean
  >;
  types: (StorePostType & { hasPosts: boolean })[];
  pages: { kind: string; title: string; href: string }[];
};

export function browseDestinations({ sections, types }: StoreContents): Destination[] {
  const products = [
    ["courses", "Courses"],
    ["test-series", "Test series"],
    ["study-notes", "Study notes"],
    ["bundles", "Bundles"],
    ["live-courses", "Live courses"],
    ["one-on-one", "1:1 classes"],
  ] as const;
  return [
    ...products.map(([id, label]) => ({ id, label, href: `/${id}`, hasContent: sections[id], byDefault: true })),
    { id: "free", label: "Free", href: "/free", hasContent: sections.free, byDefault: true },
    ...types.map((type) => ({ id: `type:${type.slug}`, label: type.label, href: `/${type.slug}`, hasContent: type.hasPosts, byDefault: true })),
    { id: "posts", label: "All posts", href: "/posts", hasContent: types.some((type) => type.hasPosts), byDefault: false },
    { id: "events", label: "Events", href: "/events", hasContent: sections.events, byDefault: false },
    { id: "home", label: "Home", href: "/", hasContent: true, byDefault: false },
    { id: "about", label: "About", href: "/about", hasContent: true, byDefault: false },
    { id: "contact", label: "Contact", href: "/contact", hasContent: true, byDefault: false },
  ];
}

export function footerDestinations(contents: StoreContents): Record<FooterColumnId, Destination[]> {
  const page = (id: string, label: string, href: string): Destination => ({ id, label, href, hasContent: true, byDefault: true });
  return {
    browse: browseDestinations(contents),
    account: [page("dashboard", "My dashboard", "/learn"), page("orders", "Orders and receipts", "/learn/orders"), page("login", "Sign in", "/login")],
    info: [
      page("about", "About", "/about"),
      page("contact", "Contact", "/contact"),
      ...contents.pages.map((own) => page(`page:${own.kind}`, own.title, own.href)),
    ],
  };
}

export type ArrangedLink = {
  id: string;
  label: string;
  /** The name it has when the teacher gives it none. */
  usualLabel: string;
  href: string;
  show: LinkShow;
  hasContent: boolean;
};

/**
 * Every link in the teacher's order. Links to things that are gone are dropped, and anything new since
 * the menu was saved, such as a type's first post, goes to the end.
 */
export function arrangeLinks(destinations: Destination[], saved: SavedLink[] | undefined): ArrangedLink[] {
  const left = new Map(destinations.map((destination) => [destination.id, destination]));
  const chosen = (saved ?? []).flatMap((link): ArrangedLink[] => {
    if (isOwnLink(link.id)) {
      return link.label && link.href ? [{ id: link.id, label: link.label, usualLabel: "", href: link.href, show: link.show, hasContent: true }] : [];
    }
    const found = left.get(link.id);
    if (!found) return [];
    left.delete(link.id);
    return [{ id: found.id, label: link.label ?? found.label, usualLabel: found.label, href: found.href, show: link.show, hasContent: found.hasContent }];
  });
  const rest = [...left.values()].map((found): ArrangedLink => ({
    id: found.id,
    label: found.label,
    usualLabel: found.label,
    href: found.href,
    show: found.byDefault ? "auto" : "hidden",
    hasContent: found.hasContent,
  }));
  return [...chosen, ...rest];
}

export const isLinkShown = (link: Pick<ArrangedLink, "show" | "hasContent">) =>
  link.show === "always" || (link.show === "auto" && link.hasContent);

export const toSavedLinks = (links: ArrangedLink[]): SavedLink[] =>
  links.map((link) => ({
    id: link.id,
    show: link.show,
    ...(isOwnLink(link.id) ? { href: link.href.trim(), label: link.label } : link.label.trim() && link.label !== link.usualLabel ? { label: link.label } : {}),
  }));

export type ArrangedColumn = { id: FooterColumnId; title: string; hidden: boolean; items: ArrangedLink[] };

/** Until the footer is saved, its first column repeats the menu. */
export function arrangeFooter(contents: StoreContents, footer: StoreFooter | null, nav: StoreNav | null): ArrangedColumn[] {
  const destinations = footerDestinations(contents);
  const saved = footer?.columns ?? [];
  const order = [...saved.map((column) => column.id), ...FOOTER_COLUMNS.filter((id) => !saved.some((column) => column.id === id))];
  return order.map((id) => {
    const column = saved.find((one) => one.id === id);
    return {
      id,
      title: column?.title ?? FOOTER_COLUMN_TITLES[id],
      hidden: column?.hidden ?? false,
      items: arrangeLinks(destinations[id], column?.items ?? (id === "browse" ? nav?.items : undefined)),
    };
  });
}
