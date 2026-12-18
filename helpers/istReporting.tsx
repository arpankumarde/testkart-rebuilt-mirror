import { istCalendarDate, shiftCalendarDate, isCalendarDate } from "./searchReportDateRange";
export { istCalendarDate, shiftCalendarDate, isCalendarDate };
export const IST_ZONE = "Asia/Kolkata";

// Date pickers store a wall-calendar selection in browser local time.
export function pickedDay(date: Date): string {
  return [String(date.getFullYear()).padStart(4,"0"), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");
}
export function istStart(value: string | Date, days = 0): Date {
  const day = typeof value === "string" && isCalendarDate(value)
    ? value : istCalendarDate(new Date(value));
  return new Date(shiftCalendarDate(day, days) + "T00:00:00+05:30");
}

// Every end is exclusive. Calendar arithmetic uses UTC fields on date labels only.
export function istPeriod(period: string, from?: string, to?: string, now = new Date()): {startDate?:Date;endDate?:Date} {
  if (period === "all") return {};
  if (period === "custom") return {
    startDate: from ? istStart(from) : undefined,
    endDate: to ? istStart(to, 1) : undefined
  };
  const today = istCalendarDate(now);
  const calendar = new Date(today+"T00:00:00Z");
  const prior = period.startsWith("last_");
  if (period === "today" || period === "yesterday" || period.endsWith("_week")) {
    const week = period.endsWith("_week");
    const offset = week ? -(calendar.getUTCDay()+6)%7 - (prior?7:0) : period==="yesterday"?-1:0;
    return {startDate:istStart(today,offset),endDate:istStart(today,offset+(week?7:1))};
  }
  const size = period.endsWith("_year") ? 12 : period.endsWith("_quarter") ? 3 : 1;
  const month = Math.floor(calendar.getUTCMonth()/size)*size - (prior?size:0);
  const boundary = (m:number) => istStart(new Date(Date.UTC(calendar.getUTCFullYear(),m,1)).toISOString().slice(0,10));
  return {startDate:boundary(month),endDate:boundary(month+size)};
}