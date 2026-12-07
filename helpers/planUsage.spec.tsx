import { istMonthStart } from "./planUsage";

describe("istMonthStart", () => {
  it("starts the month at IST midnight on the 1st", () => {
    expect(istMonthStart(new Date("2026-12-16T10:00:00Z")).toISOString()).toBe("2026-11-30T18:30:00.000Z");
  });

  it("uses the IST month when UTC is still in the previous one", () => {
    expect(istMonthStart(new Date("2026-12-31T19:00:00Z")).toISOString()).toBe("2026-12-31T18:30:00.000Z");
  });
});