import {
  allPostTypes,
  firstPostType,
  freePostSlug,
  hasPostContent,
  isReservedTypeSlug,
  MAX_POST_SLUG,
  postStatus,
  savedPostTypes,
  storeFileKey,
  storePostPath,
  tidyTags,
  toPostSlug,
} from "./storePosts";

describe("post types", () => {
  it("puts the type first in the address", () => {
    expect(storePostPath("tips", "exam-news")).toBe("/exam-news/tips");
  });

  it("reads the teacher's types and skips broken entries", () => {
    const own = savedPostTypes({ postTypes: [{ slug: "success-stories", name: "Success stories" }, { slug: 4 }, null] });
    expect(own).toEqual([{ slug: "success-stories", name: "Success stories", label: "Success stories" }]);
    expect(savedPostTypes(null)).toEqual([]);
  });

  it("starts with no types and offers an older one only while a post uses it", () => {
    const own = savedPostTypes({ postTypes: [{ slug: "success-stories", name: "Success stories" }] });
    expect(allPostTypes([], [])).toEqual([]);
    expect(allPostTypes(own, ["success-stories", "blog", "blog"]).map((type) => type.name)).toEqual(["Blog", "Success stories"]);
  });

  it("shows a renamed older type once, under its new name", () => {
    const own = savedPostTypes({ postTypes: [{ slug: "blog", name: "Journal" }] });
    expect(allPostTypes(own, ["blog"]).map((type) => type.name)).toEqual(["Journal"]);
  });

  it("starts a teacher without posts on a blog, their own if they have one", () => {
    const own = (slug: string, name: string) => savedPostTypes({ postTypes: [{ slug, name }] });
    expect(firstPostType([])).toBe("blog");
    expect(firstPostType(own("success-stories", "Success stories"))).toBe("blog");
    expect(firstPostType(own("job-alerts", "Blog"))).toBe("job-alerts");
  });

  it("never clashes with pages the website already has", () => {
    expect(isReservedTypeSlug("courses")).toBe(true);
    expect(isReservedTypeSlug("exam-news")).toBe(false);
  });
});

describe("tidyTags", () => {
  it("drops hashes, blanks and repeats whatever their capitals", () => {
    expect(tidyTags([" #SSC  CGL ", "ssc cgl", "", "#", "Maths"])).toEqual(["SSC CGL", "Maths"]);
  });
});

describe("postStatus", () => {
  it("tells published, scheduled and draft apart", () => {
    const publishAt = new Date();
    expect(postStatus({ published: true, publishAt: null })).toBe("published");
    expect(postStatus({ published: false, publishAt })).toBe("scheduled");
    expect(postStatus({ published: false, publishAt: null })).toBe("draft");
  });
});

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