export type SearchReportRange = { startDate: string; endDate: string };
export type SearchReportPreset = "today" | "yesterday" | "7" | "30" | "90";
const DAY_MS = 86_400_000;
export const SEARCH_REPORT_MAX_DAYS = 90;

export function istCalendarDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)?.value;
  return [part("year"), part("month"), part("day")].join("-");
}
export function shiftCalendarDate(date: string, days: number): string {
  return new Date(Date.parse(date + "T00:00:00Z") + days * DAY_MS).toISOString().slice(0, 10);
}
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function searchReportPreset(preset: SearchReportPreset, now = new Date()): SearchReportRange {
  const today = istCalendarDate(now);
  if (preset === "yesterday") {
    const yesterday = shiftCalendarDate(today, -1);
    return { startDate: yesterday, endDate: yesterday };
  }
  const days = preset === "today" ? 1 : Number(preset);
  return { startDate: shiftCalendarDate(today, 1 - days), endDate: today };
}
export function searchReportRangeDays(range: SearchReportRange): number {
  return (Date.parse(range.endDate + "T00:00:00Z") - Date.parse(range.startDate + "T00:00:00Z")) / DAY_MS + 1;
}
export function validateSearchReportRange(range: SearchReportRange, now = new Date()): string | null {
  if (!isCalendarDate(range.startDate) || !isCalendarDate(range.endDate)) return "Choose valid start and end dates.";
  if (range.startDate > range.endDate) return "Start date must be on or before the end date.";
  const today = istCalendarDate(now);
  if (range.endDate > today) return "Dates cannot be in the future.";
  if (range.startDate < shiftCalendarDate(today, 1 - SEARCH_REPORT_MAX_DAYS)) return "Search data is retained for the last 90 days.";
  return null;
}
export function fillSearchReportDays(range: SearchReportRange, rows: { date: string; count: number }[]) {
  const byDate = new Map(rows.map(row => [row.date, row.count]));
  return Array.from({ length: Math.min(SEARCH_REPORT_MAX_DAYS, Math.max(0, searchReportRangeDays(range))) }, (_, index) => {
    const date = shiftCalendarDate(range.startDate, index);
    return { date, count: byDate.get(date) ?? 0 };
  });
}