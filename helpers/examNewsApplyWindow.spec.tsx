import { examNewsApplyWindow } from "./examNewsApplyWindow";

const { parseDay, fromKeyDates, status } = examNewsApplyWindow;

describe("parseDay", () => {
  it("reads the day whatever follows it", () => {
    expect(parseDay("8 January 2027")).toBe("2027-01-08");
    expect(parseDay("8 January 2027, 5:00 PM")).toBe("2027-01-08");
    expect(parseDay("22 November 2026,11:59 PM")).toBe("2026-11-22");
    expect(parseDay("11 November  2026")).toBe("2026-11-11");
    expect(parseDay("30 December 2026 Extended")).toBe("2026-12-30");
  });

  it("gives nothing for tentative, partial or mistyped dates", () => {
    for (const label of [null, "", "To be announced", "March 2027", "06 December 202", "31 December 2026 (Tentative", "31 February 2027"]) {
      expect(parseDay(label)).toBeNull();
    }
  });
});

describe("fromKeyDates", () => {
  it("reads the application window and skips correction, fee and scrutiny rows", () => {
    expect(
      fromKeyDates([
        { eventName: "Application window", startLabel: "2 December 2026", endLabel: "22 December 2026" },
        { eventName: "Application Scrutiny", startLabel: "23 December 2026", endLabel: "30 January 2027" },
        { eventName: "Application Correction Window", startLabel: "24 December 2026", endLabel: "26 December 2026" },
        { eventName: "Last Date for Application Fee Payment", startLabel: null, endLabel: "23 December 2026" },
      ]),
    ).toEqual({ applyStart: "2026-12-02", applyEnd: "2026-12-22" });
  });

  it("uses an extended deadline", () => {
    expect(
      fromKeyDates([
        { eventName: "Application window", startLabel: "22 August 2026", endLabel: "11 September 2026" },
        { eventName: "Extended Application Deadline", startLabel: null, endLabel: "14 September 2026, 6:00 PM" },
      ]).applyEnd,
    ).toBe("2026-09-14");
  });

  it("leaves the end unknown when any end date cannot be read", () => {
    expect(
      fromKeyDates([
        { eventName: "Application window", startLabel: "22 August 2026", endLabel: "11 September 2026" },
        { eventName: "Extended Application Deadline", startLabel: null, endLabel: "October 2026" },
      ]).applyEnd,
    ).toBeNull();
  });

  it("has no window for a story without application dates", () => {
    expect(fromKeyDates([{ eventName: "Exam", startLabel: "15 March 2027", endLabel: "10 April 2027" }])).toEqual({
      applyStart: null,
      applyEnd: null,
    });
  });
});

describe("status", () => {
  const applyWindow = { applyStart: "2026-12-20", applyEnd: "2027-01-08" };

  it("moves from upcoming to open, urgent and closed", () => {
    expect(status(applyWindow, "2026-12-19")).toEqual({ tone: "upcoming", label: "Apply from 20 Dec 2026" });
    expect(status(applyWindow, "2026-12-26")).toEqual({ tone: "open", label: "Apply by 8 Jan 2027" });
    expect(status(applyWindow, "2027-01-01")).toEqual({ tone: "urgent", label: "7 days left to apply" });
    expect(status(applyWindow, "2027-01-07")).toEqual({ tone: "urgent", label: "1 day left to apply" });
    expect(status(applyWindow, "2027-01-08")).toEqual({ tone: "urgent", label: "Last day to apply" });
    expect(status(applyWindow, "2027-01-09")).toEqual({ tone: "closed", label: "Applications closed" });
  });

  it("gives only the fixed date when today is not known", () => {
    expect(status(applyWindow, null)).toEqual({ tone: "open", label: "Apply by 8 Jan 2027" });
  });

  it("says nothing once open when the end date is unknown", () => {
    expect(status({ applyStart: "2026-12-20", applyEnd: null }, "2026-12-26")).toBeNull();
  });
});