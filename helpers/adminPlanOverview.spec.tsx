import { describeRecordedPlanRates } from "./adminPlanOverview";

describe("admin recorded plan display", () => {
  const base = { name: "Business", catalogVersion: 2, standard: 20, accountOverride: null,
    subscriptionOverride: null, subscriptionIsTrial: false };
  it("shows the catalogue rate for a current business plan", () => {
    expect(describeRecordedPlanRates(base)).toEqual({ standard: 20, effective: 20, source: "Standard", brandedCatalogueRate: 10 });
  });
  it("does not mistake the website catalogue rate for a legacy agreement", () => {
    expect(describeRecordedPlanRates({ ...base, name: "Business Plan", catalogVersion: 1 }).brandedCatalogueRate).toBeNull();
  });
  it("shows the source of a recorded rate, including a zero rate", () => {
    expect(describeRecordedPlanRates({ ...base, accountOverride: 0, subscriptionOverride: 15 })).toEqual({ standard: 20, effective: 0, source: "Account agreement", brandedCatalogueRate: 10 });
    expect(describeRecordedPlanRates({ ...base, subscriptionOverride: 15, subscriptionIsTrial: true }).source).toBe("Trial agreement");
  });
});