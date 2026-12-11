import { bundleMinKind, lacksRequiredPreview, minimumPriceError } from "./minimumPrice";

describe("minimumPriceError", () => {
  it("always allows free items", () => {
    expect(minimumPriceError("course", { price: 0 })).toBeNull();
  });

  it("holds each kind to its floor", () => {
    expect(minimumPriceError("studyNote", { price: 48 })).not.toBeNull();
    expect(minimumPriceError("studyNote", { price: 49 })).toBeNull();
    expect(minimumPriceError("course", { price: 148 })).not.toBeNull();
    expect(minimumPriceError("course", { price: "149.00" })).toBeNull();
  });

  it("judges the discounted price", () => {
    expect(minimumPriceError("test", { price: 99, discountPrice: 29 })).not.toBeNull();
  });

  it("keeps an unchanged older price but not a new low one", () => {
    expect(minimumPriceError("test", { price: 20 }, { price: "20.00" })).toBeNull();
    expect(minimumPriceError("test", { price: 30 }, { price: "20.00" })).not.toBeNull();
    expect(minimumPriceError("test", { price: 20 }, { price: 0 })).not.toBeNull();
  });

  it("rechecks a bundle when adding a course raises its floor", () => {
    expect(bundleMinKind(1)).toBe("courseBundle");
    expect(minimumPriceError("courseBundle", { price: 99 }, { price: 99, kind: "bundle" })).not.toBeNull();
  });
});

describe("lacksRequiredPreview", () => {
  it("needs at least 1 preview page on some file", () => {
    expect(lacksRequiredPreview([])).toBeTrue();
    expect(lacksRequiredPreview([{ previewEnabled: false }])).toBeTrue();
    expect(lacksRequiredPreview([{ previewEnabled: true, previewPages: 0 }])).toBeTrue();
    expect(lacksRequiredPreview([{ previewEnabled: true, previewPages: 1 }])).toBeFalse();
  });
});