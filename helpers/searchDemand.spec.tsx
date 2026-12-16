import { classifySearchDemand, searchDemandLabel } from "./searchDemand";

describe("anonymous search demand classification", () => {
  it("recognizes educational topics from submitted search phrases", () => {
    expect(searchDemandLabel(classifySearchDemand("neet mock test")!)).toBe("NEET UG · Mock tests");
    expect(searchDemandLabel(classifySearchDemand("NEET physics mock test")!)).toBe("NEET UG · Physics · Mock tests");
    expect(searchDemandLabel(classifySearchDemand("class 10 maths sample papers")!)).toBe("Class 10 · Mathematics · Sample papers");
  });
  it("uses catalogue context for searches that don't specify a product type", () => {
    expect(searchDemandLabel(classifySearchDemand("neet", "Mock tests")!)).toBe("NEET UG · Mock tests");
    expect(searchDemandLabel(classifySearchDemand("neet", "Courses")!)).toBe("NEET UG · Courses");
    expect(searchDemandLabel(classifySearchDemand("biology", "Study notes")!)).toBe("Biology · Study notes");
    expect(searchDemandLabel(classifySearchDemand("an unrecognized private name", "Teachers")!)).toBe("Teachers");
    expect(classifySearchDemand("student@example.com", "Courses")).toBeNull();
  });
  it("does not return or persist arbitrary strings", () => {
    expect(searchDemandLabel(classifySearchDemand("unrecognized private words")!)).toBe("Other searches");
    expect(searchDemandLabel(classifySearchDemand("private words chemistry notes")!)).toBe("Chemistry · Study notes");
    expect(classifySearchDemand("student@example.com")).toBeNull();
    expect(classifySearchDemand("1234567890")).toBeNull();
    expect(classifySearchDemand("https://example.com/notes")).toBeNull();
    expect(searchDemandLabel({exam:"arbitrary supplied value",subject:"",resource:""})).toBeNull();
  });
});