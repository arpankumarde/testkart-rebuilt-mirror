import { currentPlanBrandedFee } from "./currentPlanBrandedFee";

describe("current plan branded fee visibility", () => {
  it("shows Business plan pricing without a live website", () => {
    expect(currentPlanBrandedFee({ businessActive: true })).toEqual({ rate: 10, label: "Plan rate" });
  });
  it("shows zero as a recorded rate on a live website", () => {
    expect(currentPlanBrandedFee({ businessActive: false, websiteState: "live", agreement: { status: "active", websiteAppRate: 0 } })).toEqual({ rate: 0, label: "Recorded rate" });
  });
  it("hides branded pricing for teachers without an active Business plan or live website, even with recorded terms", () => {
    for (const websiteState of [null, "off", "plan_ended", "suspended"]) {
      expect(currentPlanBrandedFee({ businessActive: false, websiteState, agreement: { status: "active", websiteAppRate: 0 } })).toBeNull();
    }
  });
  it("ignores expired agreements and never invents a legacy rate", () => {
    const agreement = { status: "expired", websiteAppRate: 0 };
    expect(currentPlanBrandedFee({ businessActive: true, agreement })).toEqual({ rate: 10, label: "Plan rate" });
    expect(currentPlanBrandedFee({ businessActive: false, websiteState: "live", agreement })).toEqual({ rate: null, label: "Not recorded" });
  });
});