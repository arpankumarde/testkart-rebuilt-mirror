import {istPeriod,istCalendarDate,istStart,pickedDay} from "./istReporting";

describe("IST report boundaries",()=>{
  const now = new Date("2026-12-31T18:30:00.000Z");
  it("switches on the exact midnight and preserves the preceding millisecond",()=>{
    expect(istCalendarDate(new Date(now.getTime()-1))).toBe("2026-12-31");
    expect(istCalendarDate(now)).toBe("2027-01-01");
    expect(istStart("2027-01-01").toISOString()).toBe(now.toISOString());
  });
  it("keeps adjacent presets contiguous across the year",()=>{
    for(const [period,first,next] of [
      ["today","2027-01-01","2027-01-02"],["yesterday","2026-12-31","2027-01-01"],
      ["this_week","2026-12-28","2027-01-04"],["last_week","2026-12-21","2026-12-28"],
      ["this_month","2027-01-01","2027-02-01"],["last_month","2026-12-01","2027-01-01"],
      ["this_quarter","2027-01-01","2027-04-01"],["last_quarter","2026-10-01","2027-01-01"],
      ["this_year","2027-01-01","2028-01-01"],["last_year","2026-01-01","2027-01-01"]
    ]){
      const result=istPeriod(period,undefined,undefined,now);
      expect(result.startDate?.toISOString()).toBe(istStart(first).toISOString());
      expect(result.endDate?.toISOString()).toBe(istStart(next).toISOString());
    }
  });
  it("keeps the selected leap day and excludes the next midnight",()=>{
    const day=pickedDay(new Date(2024,1,29));
    const range=istPeriod("custom",day,day);
    expect(range.startDate?.toISOString()).toBe("2024-02-28T18:30:00.000Z");
    expect(range.endDate?.toISOString()).toBe("2024-02-29T18:30:00.000Z");
    expect(istPeriod("all")).toEqual({});
    expect(istPeriod("custom",undefined,day).startDate).toBeUndefined();
  });
});