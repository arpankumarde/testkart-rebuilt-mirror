import { classifySearchDemand, searchDemandLabel, safeSearchPhrase, getSearchDemandEntry, searchDemandEntryKey } from "./searchDemand";
import { schema } from "../endpoints/analytics/search-demand_POST.schema";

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

describe("educational search phrases", () => {
  it("preserves educational words, order, years and modifiers with normalized spacing", () => {
    for (const phrase of ["neet mock test 2027", "ugc net paper 1", "jee mains physics notes", "free neet test series", "class 10 maths sample paper"]) {
      expect(safeSearchPhrase(phrase.toUpperCase())).toBe(phrase);
      expect(searchDemandEntryKey(getSearchDemandEntry(phrase)!)).toBe("query:" + phrase);
    }
    expect(safeSearchPhrase("  NEET   physics mock test ")).toBe("neet physics mock test");
    expect(searchDemandEntryKey(getSearchDemandEntry("mock test neet")!)).not.toBe(searchDemandEntryKey(getSearchDemandEntry("neet mock test")!));
  });
  it("never sends unknown words, personal details or arbitrary identifiers as a search phrase", () => {
    for (const phrase of ["private name neet", "student@example.com", "neet 9876543210", "neet https://example.com", "neet 1234 5678", "private words chemistry notes"]) {
      expect(safeSearchPhrase(phrase)).toBeNull();
      expect(searchDemandEntryKey({query:phrase})).toBeNull();
    }
    expect(getSearchDemandEntry("student@example.com")).toBeNull();
    expect(searchDemandEntryKey(getSearchDemandEntry("private words chemistry notes")!)).toBe("Chemistry · Study notes");
  });
  it("accepts both new educational phrases and older clients' grouped entries, with a bounded batch", () => {
    const topic = {exam:"NEET UG", subject:"", resource:"Mock tests"};
    expect(schema.safeParse({entries:[{query:"neet mock test",count:1},{topic,count:2}]}).success).toBeTrue();
    expect(schema.safeParse({entries:[{query:"neet mock test",count:21}]}).success).toBeFalse();
    expect(schema.safeParse({entries:[{query:"neet mock test",topic,count:1}]}).success).toBeFalse();
  });
});