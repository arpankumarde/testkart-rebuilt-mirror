import { addMonthsToDay, debitMonthRefusal, nextOpenDebitDay } from "./mandateDebitMonths";
import { renewedEndDate } from "./activateTeacherSubscription";

describe("mandateDebitMonths", () => {
  it("adds calendar months and clamps to the month's last day", () => {
    expect(addMonthsToDay("2026-10-22", 1)).toBe("2026-11-22");
    expect(addMonthsToDay("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonthsToDay("2026-12-15", 1)).toBe("2027-01-15");
  });

  it("opens the month after the last debit, one day past the boundary", () => {
    // 30 days after a 22 October sign-up is still October's month.
    expect(nextOpenDebitDay("2026-10-22", "2026-10-22")).toBe("2026-11-23");
    expect(nextOpenDebitDay("2026-10-22", "2026-11-21")).toBe("2026-11-23");
    expect(nextOpenDebitDay("2026-10-22", "2026-11-22")).toBe("2026-12-23");
    expect(nextOpenDebitDay("2026-10-22", "2026-11-25")).toBe("2026-12-23");
    expect(nextOpenDebitDay("2027-01-31", "2027-01-31")).toBe("2027-03-01");
  });

  it("refuses a debit day before the month opens", () => {
    const month = { openDay: "2026-12-23", usedByFailure: true };
    expect(debitMonthRefusal(month, "2026-11-29")).toMatch(/failed attempt.*23 Dec 2026/);
    expect(debitMonthRefusal(month, "2026-12-23")).toBeNull();
    expect(debitMonthRefusal(null, "2026-11-29")).toBeNull();
  });
});

describe("renewedEndDate", () => {
  it("extends an on-time renewal from the current end date", () => {
    const end = new Date("2026-12-17T03:21:05Z");
    expect(renewedEndDate(end, 30, new Date("2026-12-16T00:30:00Z")).toISOString()).toBe("2027-01-16T03:21:05.000Z");
  });

  it("starts a late renewal on the day it was paid", () => {
    const paidAt = new Date("2026-12-23T00:30:00Z");
    expect(renewedEndDate(new Date("2026-11-21T13:56:56Z"), 30, paidAt).toISOString()).toBe("2027-01-22T00:30:00.000Z");
  });
});
