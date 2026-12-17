import { istCalendarDate, searchReportPreset, searchReportRangeDays, validateSearchReportRange, fillSearchReportDays } from "./searchReportDateRange";
import { schema, resolveSearchReportRange, getSearchReport } from "../endpoints/admin/analytics/search_GET.schema";

describe("Search Insights date filters", () => {
  const now = new Date("2026-12-25T19:00:00Z");
  it("uses the IST day, including the UTC-to-IST midnight boundary", () => {
    expect(istCalendarDate(now)).toBe("2026-12-26");
    expect(searchReportPreset("today", now)).toEqual({ startDate:"2026-12-26", endDate:"2026-12-26" });
    expect(searchReportPreset("yesterday", now)).toEqual({ startDate:"2026-12-25", endDate:"2026-12-25" });
    expect(searchReportPreset("7", now)).toEqual({ startDate:"2026-12-20", endDate:"2026-12-26" });
    expect(searchReportRangeDays(searchReportPreset("90", now))).toBe(90);
  });
  it("allows single-day or inclusive custom ranges and rejects invalid dates", () => {
    expect(validateSearchReportRange({startDate:"2026-12-10",endDate:"2026-12-12"},now)).toBeNull();
    expect(searchReportRangeDays({startDate:"2026-12-10",endDate:"2026-12-12"})).toBe(3);
    expect(validateSearchReportRange({startDate:"2026-12-26",endDate:"2026-12-26"},now)).toBeNull();
    for (const range of [
      {startDate:"2026-12-12",endDate:"2026-12-10"},
      {startDate:"2026-12-26",endDate:"2026-12-27"},
      {startDate:"2026-09-01",endDate:"2026-12-26"},
      {startDate:"2026-11-31",endDate:"2026-12-26"},
      {startDate:"",endDate:"2026-12-26"},
    ]) expect(validateSearchReportRange(range,now)).not.toBeNull();
  });
  it("fills missing chart dates with zero searches", () => {
    expect(fillSearchReportDays({startDate:"2026-12-10",endDate:"2026-12-12"},[{date:"2026-12-11",count:5}])).toEqual([
      {date:"2026-12-10",count:0},{date:"2026-12-11",count:5},{date:"2026-12-12",count:0},
    ]);
  });
  it("supports existing rolling day requests and validates explicit server date ranges", () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(now);
    try {
      expect(resolveSearchReportRange(schema.parse({days:"7"}))).toEqual(searchReportPreset("7",now));
      expect(resolveSearchReportRange(schema.parse({startDate:"2026-12-25",endDate:"2026-12-25"}))).toEqual(searchReportPreset("yesterday",now));
      expect(schema.safeParse({startDate:"2026-12-26"}).success).toBeFalse();
      expect(schema.safeParse({startDate:"2026-12-26",endDate:"2026-12-27"}).success).toBeFalse();
    } finally { jasmine.clock().uninstall(); }
  });
  it("sends both selected date boundaries to the report endpoint", async () => {
    const fetchSpy = spyOn(globalThis,"fetch").and.resolveTo(new Response(JSON.stringify({total:0})));
    await getSearchReport({startDate:"2026-12-10",endDate:"2026-12-15"});
    expect(fetchSpy).toHaveBeenCalledWith("/_api/admin/analytics/search?startDate=2026-12-10&endDate=2026-12-15");
  });
});