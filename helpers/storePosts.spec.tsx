import { freePostSlug, hasPostContent, MAX_POST_SLUG, storeFileKey, toPostSlug } from "./storePosts";

describe("storeFileKey", () => {
  it("keeps files in the store's folder under a readable name", () => {
    expect(storeFileKey("exammintappsc", "content.pdf", "", "pdf")).toBe("store/exammintappsc/content.pdf");
    expect(storeFileKey("exammintappsc", "Old Paper (2024).final.PDF", "2", "pdf")).toBe("store/exammintappsc/old-paper-2024-final-2.pdf");
  });

  it("cannot leave the folder and always has a name", () => {
    expect(storeFileKey("mockverse", "../../avatars/x.pdf", "", "pdf")).toBe("store/mockverse/avatars-x.pdf");
    expect(storeFileKey("mockverse", "प्रश्न.pdf", "", "pdf")).toBe("store/mockverse/file.pdf");
  });
});

describe("freePostSlug", () => {
  it("uses what the teacher typed, then the title, then a plain fallback", () => {
    expect(freePostSlug("SSC CGL Plan", "Anything", [])).toBe("ssc-cgl-plan");
    expect(freePostSlug("", "How to crack SSC CGL 2027?", [])).toBe("how-to-crack-ssc-cgl-2027");
    expect(freePostSlug("", "एसएससी की तैयारी", [])).toBe("post");
  });

  it("avoids addresses already used", () => {
    expect(freePostSlug("", "Tips", ["tips", "tips-2"])).toBe("tips-3");
  });

  it("stays inside the length the database allows", () => {
    const long = "a".repeat(200);
    const first = freePostSlug("", long, []);
    expect(freePostSlug("", long, [first]).length).toBeLessThanOrEqual(MAX_POST_SLUG);
  });
});

describe("toPostSlug", () => {
  it("drops accents and never starts or ends with a hyphen", () => {
    expect(toPostSlug("  --Résumé tips!  ")).toBe("resume-tips");
  });
});

describe("hasPostContent", () => {
  it("counts text or an image, not empty markup", () => {
    expect(hasPostContent("<p></p>")).toBe(false);
    expect(hasPostContent("<p>Hi</p>")).toBe(true);
    expect(hasPostContent('<img src="https://cdn.testkart.in/store-posts/a.webp">')).toBe(true);
  });
});