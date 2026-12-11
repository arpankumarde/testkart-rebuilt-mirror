import { sponsorshipPrice } from "./sponsorshipPricing";
describe("sponsorship pricing", () => {
  it("charges each tier's exact platform fee", () => {
    expect([28,25,23,20,18].map(rate => sponsorshipPrice(1000,null,rate).commissionAmount)).toEqual([280,250,230,200,180]);
  });
  it("uses current discounted price with no extra waiver", () => {
    expect(sponsorshipPrice(999,499,25).commissionAmount).toBe(124.75);
    expect(sponsorshipPrice(2,null,18).commissionAmount).toBe(0.36);
  });
  it("rejects invalid rates and ignores invalid discounts", () => {
    expect(() => sponsorshipPrice(100,null,-1)).toThrow();
    expect(sponsorshipPrice(100,0,25).commissionAmount).toBe(25);
  });
});