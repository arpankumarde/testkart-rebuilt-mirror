import {
  appearanceSchema,
  arrangeFooter,
  arrangeLinks,
  browseDestinations,
  isLinkAddress,
  isLinkShown,
  moveTypeLinks,
  newOwnLinkId,
  savedAppearance,
  toSavedLinks,
  type SavedLink,
  type StoreContents,
} from "./storeAppearance";

const contents: StoreContents = {
  sections: {
    courses: true,
    "test-series": false,
    "study-notes": false,
    bundles: false,
    "live-courses": false,
    "one-on-one": false,
    free: false,
    events: false,
  },
  types: [
    { slug: "blog", name: "Blog post", label: "Blog", hasPosts: true },
    { slug: "exam-news", name: "Exam news", label: "Exam news", hasPosts: false },
  ],
  pages: [{ kind: "terms", title: "Terms of use", href: "/legal/terms" }],
};
const destinations = browseDestinations(contents);
const shown = (links: ReturnType<typeof arrangeLinks>) => links.filter(isLinkShown).map((link) => link.id);

describe("arrangeLinks", () => {
  it("shows only pages with content until a menu is saved", () => {
    expect(shown(arrangeLinks(destinations, undefined))).toEqual(["courses", "type:blog"]);
  });

  it("follows the saved order, names and visibility, and an empty page only when asked", () => {
    const links = arrangeLinks(destinations, [
      { id: "type:exam-news", show: "always" },
      { id: "type:blog", show: "auto", label: "Articles" },
      { id: "courses", show: "hidden" },
      { id: "test-series", show: "auto" },
    ]);
    expect(shown(links)).toEqual(["type:exam-news", "type:blog"]);
    expect(links[1].label).toBe("Articles");
  });

  it("drops links to things that are gone and adds new ones at the end", () => {
    const links = arrangeLinks(destinations, [
      { id: "type:gone", show: "auto" },
      { id: "live-tests", show: "always" },
      { id: "home", show: "auto" },
    ]);
    expect(shown(links)).toEqual(["home", "courses", "type:blog"]);
  });

  it("saves back what it arranged, without repeating usual names", () => {
    const own = { id: newOwnLinkId(), label: "Telegram", show: "auto" as const, href: "https://t.me/example" };
    const saved = toSavedLinks(arrangeLinks(destinations, [own, { id: "courses", show: "auto" }]));
    expect(saved[0]).toEqual(own);
    expect(saved[1]).toEqual({ id: "courses", show: "auto" });
    expect(appearanceSchema.safeParse({ nav: { items: saved, home: null } }).success).toBe(true);
  });
});

describe("arrangeFooter", () => {
  it("repeats the menu in its first column until the footer is saved", () => {
    const nav = { items: [{ id: "type:blog", show: "auto" as const }, { id: "courses", show: "hidden" as const }], home: null };
    expect(shown(arrangeFooter(contents, null, nav)[0].items)).toEqual(["type:blog"]);
  });

  it("keeps the saved column order and adds missing columns", () => {
    const footer = { columns: [{ id: "info" as const, title: "About us", hidden: true, items: [] }], showTagline: true, showSocials: false };
    const columns = arrangeFooter(contents, footer, null);
    expect(columns.map((column) => column.id)).toEqual(["info", "browse", "account"]);
    expect(columns[0].title).toBe("About us");
    expect(columns[0].hidden).toBe(true);
  });
});

describe("moveTypeLinks", () => {
  it("keeps the place and name of a type's link under its new slug, once", () => {
    const items: SavedLink[] = [
      { id: "type:blog", show: "always", label: "Journal" },
      { id: "courses", show: "auto" },
      { id: "type:exam-news", show: "hidden" },
    ];
    const footer = { columns: [{ id: "browse" as const, hidden: false, items }], showTagline: true, showSocials: true };
    const moved = moveTypeLinks({ theme: "playful", nav: { items, home: "type:blog" }, footer }, "blog", "exam-news");
    const expected: SavedLink[] = [{ id: "type:exam-news", show: "always", label: "Journal" }, items[1]];
    expect(moved.nav).toEqual({ items: expected, home: "type:exam-news" });
    expect(moved.footer?.columns[0].items).toEqual(expected);
    expect(appearanceSchema.safeParse(moved).success).toBe(true);
  });

  it("saves nothing when no menu or footer was saved", () => {
    expect(moveTypeLinks({ theme: "playful" }, "blog", "news")).toEqual({});
  });
});

describe("what can be saved", () => {
  it("accepts https addresses and pages of the website only", () => {
    expect(["/courses", "https://t.me/x"].every(isLinkAddress)).toBe(true);
    expect(["javascript:alert(1)", "http://x.com", "//evil.com", "/\\evil.com", "courses", ""].some(isLinkAddress)).toBe(false);
  });

  it("refuses the same link twice and own links without an address", () => {
    const nav = (items: unknown[]) => appearanceSchema.safeParse({ nav: { items, home: null } }).success;
    expect(nav([{ id: "courses", show: "auto" }, { id: "courses", show: "auto" }])).toBe(false);
    expect(nav([{ id: "link:abcdefgh", show: "auto", label: "Mine" }])).toBe(false);
  });

  it("falls back to the defaults when nothing readable is saved", () => {
    expect(savedAppearance({ postLayout: "mosaic", nav: 3 })).toEqual({ postLayout: "list", nav: null, footer: null });
    expect(savedAppearance(null).postLayout).toBe("list");
  });
});