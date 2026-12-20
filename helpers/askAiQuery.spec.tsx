import { catalogueKinds, guideType, topicFrom, restrictedQuery, safePrompt, plainText, isSupportQuestion } from "./askAiQuery";

describe("Ask AI source discovery", () => {
  it("extracts exam and product kind from conversational requests", () => {
    expect(topicFrom("I am preparing for APPSC Group II. Do you have mock tests?")).toBe("appsc group 2");
    expect(catalogueKinds("Find APPSC Group 2 mock tests")).toEqual(["test"]);
    expect(catalogueKinds("SSC courses and study notes")).toEqual(["course","product"]);
  });
  it("uses the current exam topic for short follow-ups", () => {
    expect(topicFrom("And free notes?", "appsc group 2")).toBe("appsc group 2");
    expect(topicFrom("Show CTET tests", "appsc group 2")).toBe("ctet");
  });
  it("recognizes published exam sections and teacher support", () => {
    expect(guideType("What is APPSC IPO eligibility criteria?")).toBe("eligibility");
    expect(topicFrom("What is APPSC IPO eligibility criteria?")).toBe("appsc ipo");
    expect(isSupportQuestion("How do I publish a course?")).toBe(true);
  });
  it("blocks sensitive details and restricted prompts", () => {
    expect(safePrompt("my email is student@example.com")).toBe(false);
    expect(safePrompt("OTP: 123456")).toBe(false);
    expect(restrictedQuery("How to bet on a lottery")).toBe(true);
    expect(restrictedQuery("APPSC group 2")).toBe(false);
  });
  it("extracts plain source passages without executable markup or links", () => {
    expect(plainText("<script>secret()</script><p>Open <b>Courses</b>.</p><a href='https://outside.test'>Guide</a>")).toBe("Open Courses .\n Guide");
  });
});