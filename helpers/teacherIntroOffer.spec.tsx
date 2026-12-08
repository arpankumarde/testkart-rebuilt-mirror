import { introOfferPriceFor, planQualifiesForIntroOffer } from "./teacherIntroOffer";

describe("teacherIntroOffer", () => {
  it("prices the first month per plan, quarterly only", () => {
    expect(introOfferPriceFor("Starter Plan", "quarterly")).toBe(1);
    expect(introOfferPriceFor("Individual Plan", "quarterly")).toBe(199);
  });

  it("has no offer for other periods or plans", () => {
    expect(introOfferPriceFor("Individual Plan", "yearly")).toBeNull();
    expect(introOfferPriceFor("Starter Plan", "monthly")).toBeNull();
    expect(introOfferPriceFor("Business Plan", "quarterly")).toBeNull();
    expect(introOfferPriceFor("Free Plan", "none")).toBeNull();
    expect(planQualifiesForIntroOffer("Individual Plan", "yearly")).toBe(false);
    expect(planQualifiesForIntroOffer("Individual Plan", "quarterly")).toBe(true);
  });
});
