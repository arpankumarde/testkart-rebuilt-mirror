import { cleanDomain, domainProblem, storeNameProblem, suggestStoreName } from "./storeRules";

describe("storeNameProblem", () => {
  it("accepts names TeachApp serves", () => {
    for (const name of ["mockverse", "exam-mint", "abc", "a1b", "a".repeat(30)]) expect(storeNameProblem(name)).toBeNull();
  });

  it("refuses bad shapes and reserved names", () => {
    for (const name of ["ab", "a".repeat(31), "-abc", "abc-", "a--b", "a_b", "Abc", "a.b", "app", "domains", "testkart"]) {
      expect(storeNameProblem(name)).not.toBeNull();
    }
  });
});

describe("suggestStoreName", () => {
  it("cleans a profile link into a name", () => {
    expect(suggestStoreName("exam_mint__appsc")).toBe("exam-mint-appsc");
    expect(suggestStoreName(`${"a".repeat(29)}_bcd`)).toBe("a".repeat(29));
  });

  it("suggests nothing when no usable name is left", () => {
    for (const slug of [null, undefined, "", "ab", "admin"]) expect(suggestStoreName(slug)).toBe("");
  });
});

describe("domains", () => {
  it("reduces what a teacher pastes to the bare domain", () => {
    for (const raw of ["ExampleMint.com", "https://www.examplemint.com/shop?a=1", " www.examplemint.com. ", "http://examplemint.com:8080"]) {
      expect(cleanDomain(raw)).toBe("examplemint.com");
    }
  });

  it("accepts main domains", () => {
    for (const domain of ["examplemint.com", "exam-mint.in", "examplemint.co.in", "examplemint.org.uk", "co.com"]) {
      expect(domainProblem(domain)).toBeNull();
    }
  });

  it("refuses subdomains, our own domains and anything else", () => {
    for (const domain of ["", "examplemint", "learn.examplemint.com", "learn.examplemint.co.in", "co.in", "teachapp.in", "x.teachapp.in", "testkart.in", "1.2.3.4", "exam mint.com", "a@b.com"]) {
      expect(domainProblem(domain)).not.toBeNull();
    }
  });
});
