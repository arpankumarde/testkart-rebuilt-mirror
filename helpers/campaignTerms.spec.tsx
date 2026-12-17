import { parseCampaignTerms } from "./campaignTerms";

describe("parseCampaignTerms", () => {
  it("takes the heading from the title line and numbers the points", () => {
    const result = parseCampaignTerms("Terms & Conditions - Winter Campaign 2026-27\n\n1. One attempt each.\n10) Dates are inclusive.");
    expect(result.heading).toBe("Winter Campaign 2026-27");
    expect(result.blocks).toEqual([
      { number: 1, text: "One attempt each." },
      { number: 10, text: "Dates are inclusive." },
    ]);
  });

  it("keeps every line when there is no title or numbering", () => {
    const result = parseCampaignTerms("Students only.\n50% of gifts are coupons.");
    expect(result.heading).toBe(null);
    expect(result.blocks).toEqual([
      { number: null, text: "Students only." },
      { number: null, text: "50% of gifts are coupons." },
    ]);
  });

  it("drops a bare title line", () => {
    const result = parseCampaignTerms("Terms and conditions\n1. Students only.");
    expect(result.heading).toBe(null);
    expect(result.blocks).toEqual([{ number: 1, text: "Students only." }]);
  });
});