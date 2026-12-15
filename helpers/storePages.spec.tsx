import {
  EMPTY_STORE_CONTACT,
  fillStorePage,
  FIXED_STORE_PAGES,
  hasPageText,
  missingForPublishing,
  ownPageKind,
  placeholdersLeft,
  storeContactSchema,
} from "./storePages";
import { STORE_PAGE_TEMPLATES } from "./storePageTemplates";

const FULL = {
  ...EMPTY_STORE_CONTACT,
  businessName: "Rao & Sons",
  address: "12 MG Road\nPune 411001",
  city: "Pune, Maharashtra",
  grievanceName: "Asha Rao",
  grievanceRole: "Academic Head",
  grievanceEmail: "help@example.com",
  grievancePhone: "+91 98765 43210",
};

describe("fillStorePage", () => {
  it("leaves no placeholder in any template when every detail is given", () => {
    for (const kind of FIXED_STORE_PAGES) {
      expect(placeholdersLeft(fillStorePage(STORE_PAGE_TEMPLATES[kind], FULL, "Rao Classes"))).toEqual([]);
    }
  });

  it("drops the line for a missing phone or email, but only when the other is given", () => {
    const noPhone = fillStorePage(STORE_PAGE_TEMPLATES.privacy, { ...FULL, grievancePhone: "" }, "Rao Classes");
    expect(noPhone).toContain("Email: help@example.com");
    expect(noPhone).not.toContain("Phone:");
    const noEmail = fillStorePage(STORE_PAGE_TEMPLATES.privacy, { ...FULL, grievanceEmail: "" }, "Rao Classes");
    expect(noEmail).not.toContain("Email: ");
    expect(placeholdersLeft(fillStorePage(STORE_PAGE_TEMPLATES.privacy, EMPTY_STORE_CONTACT, "Rao Classes"))).toContain(
      "[Grievance officer phone]"
    );
  });

  it("escapes what the teacher typed and keeps address lines", () => {
    const filled = fillStorePage("<p>[Business name]<br>[Business address]</p>", { ...FULL, businessName: "<b>A & B" }, "x");
    expect(filled).toBe("<p>&lt;b&gt;A &amp; B<br>12 MG Road<br>Pune 411001</p>");
  });
});

describe("missingForPublishing", () => {
  it("needs the officer's name, one way to reach them and an address", () => {
    expect(missingForPublishing(EMPTY_STORE_CONTACT).length).toBe(3);
    expect(missingForPublishing({ ...FULL, grievanceEmail: "" })).toEqual([]);
    expect(missingForPublishing({ ...FULL, grievanceEmail: "", grievancePhone: "" }).length).toBe(1);
  });
});

describe("ownPageKind", () => {
  it("makes an address from the title and avoids used and fixed ones", () => {
    expect(ownPageKind("Delivery & Access Policy", [])).toBe("delivery-access-policy");
    expect(ownPageKind("Terms", [])).toBe("terms-2");
    expect(ownPageKind("New", [])).toBe("new-2");
    expect(ownPageKind("Disclaimer", ["disclaimer", "disclaimer-2"])).toBe("disclaimer-3");
    expect(ownPageKind("अस्वीकरण", [])).toBe("page");
    expect(ownPageKind("a".repeat(80), []).length).toBeLessThanOrEqual(60);
  });
});

describe("storeContactSchema", () => {
  it("accepts blanks and refuses malformed emails and phones", () => {
    expect(storeContactSchema.safeParse(EMPTY_STORE_CONTACT).success).toBe(true);
    expect(storeContactSchema.safeParse(FULL).success).toBe(true);
    expect(storeContactSchema.safeParse({ ...FULL, supportEmail: "nope" }).success).toBe(false);
    expect(storeContactSchema.safeParse({ ...FULL, supportPhone: "call me" }).success).toBe(false);
  });
});

describe("hasPageText", () => {
  it("sees through empty markup", () => {
    expect(hasPageText("<p></p><p>&nbsp;</p>")).toBe(false);
    expect(hasPageText("<p>Hi</p>")).toBe(true);
  });
});
