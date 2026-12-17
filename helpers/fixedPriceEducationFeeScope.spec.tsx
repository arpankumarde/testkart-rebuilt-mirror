import { eligibleMarketplaceAgreementRate, fixedPriceEducationKind } from "./fixedPriceEducationFeeScope";

describe("standalone education sales fee scope", () => {
  it("allowlists only standalone courses and notes", () => {
    expect(fixedPriceEducationKind({ courseId: 1, mockTestId: null, digitalProductId: null })).toBe("course");
    expect(fixedPriceEducationKind({ digitalProductId: 2 })).toBe("digital_product");
    expect(fixedPriceEducationKind({ mockTestId: 3 })).toBeNull();
    expect(fixedPriceEducationKind({ bundleId: 4, courseId: 1 })).toBeNull();
    expect(fixedPriceEducationKind({ courseId: 1, mockTestId: 3 })).toBeNull();
    expect(fixedPriceEducationKind({ courseId: 1, digitalProductId: 2 })).toBeNull();
    expect(fixedPriceEducationKind({})).toBeNull();
  });
  it("returns an eligible rate including zero and no rate for absent or cleared agreements", () => {
    const base = { marketplaceRate: "12.50", expiryMode: "none", expiresAt: null, subscriptionId: null };
    expect(eligibleMarketplaceAgreementRate(base, null)).toBe(12.5);
    expect(eligibleMarketplaceAgreementRate({ ...base, marketplaceRate: "0.00" }, null)).toBe(0);
    expect(eligibleMarketplaceAgreementRate({ ...base, marketplaceRate: null }, null)).toBeNull();
    expect(eligibleMarketplaceAgreementRate(undefined, null)).toBeNull();
  });
  it("excludes expired and replaced-subscription agreements", () => {
    const now = new Date("2027-01-01T00:00:00Z");
    const base = { marketplaceRate: "15", expiryMode: "subscription", expiresAt: new Date("2027-02-01"), subscriptionId: 9 };
    expect(eligibleMarketplaceAgreementRate(base, 9, now)).toBe(15);
    expect(eligibleMarketplaceAgreementRate(base, 10, now)).toBeNull();
    expect(eligibleMarketplaceAgreementRate(base, null, now)).toBeNull();
    expect(eligibleMarketplaceAgreementRate(base, 9, new Date("2027-02-01"))).toBeNull();
    expect(eligibleMarketplaceAgreementRate({ ...base, expiryMode: "date", subscriptionId: null }, null, now)).toBe(15);
  });
  it("does not apply a rate before its creation time", () => {
    const createdAt = new Date("2027-01-02T00:00:00Z");
    const base = { marketplaceRate: "0.00", expiryMode: "none", expiresAt: null, subscriptionId: null, createdAt };
    expect(eligibleMarketplaceAgreementRate(base, null, new Date(createdAt.getTime() - 1))).toBeNull();
    expect(eligibleMarketplaceAgreementRate(base, null, createdAt)).toBe(0);
  });
});