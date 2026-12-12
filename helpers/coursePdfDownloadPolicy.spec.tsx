import { canDownloadCoursePdf, exposeCoursePdfOriginal } from "./coursePdfDownloadPolicy";

describe("course PDF download policy", () => {
  it("allows explicit downloads only for students after enrollment is verified", () => {
    expect(canDownloadCoursePdf(true, "student")).toBeTrue();
    for (const policy of [false, null, undefined]) expect(canDownloadCoursePdf(policy, "student")).toBeFalse();
    for (const role of ["teacher", "admin", null, undefined]) expect(canDownloadCoursePdf(true, role)).toBeFalse();
  });
  it("never includes a PDF original in web lesson metadata", () => {
    for (const policy of [true, false, null]) expect(exposeCoursePdfOriginal(policy, false)).toBeFalse();
  });
  it("retains native access for legacy and enabled lessons but denies restricted lessons", () => {
    expect(exposeCoursePdfOriginal(null, true)).toBeTrue();
    expect(exposeCoursePdfOriginal(true, true)).toBeTrue();
    expect(exposeCoursePdfOriginal(false, true)).toBeFalse();
  });
  it("never exposes explicitly configured PDF originals via public preview", () => {
    for (const bearer of [true, false]) {
      expect(exposeCoursePdfOriginal(true, bearer, true)).toBeFalse();
      expect(exposeCoursePdfOriginal(false, bearer, true)).toBeFalse();
    }
    expect(exposeCoursePdfOriginal(null, true, true)).toBeTrue();
  });
});
