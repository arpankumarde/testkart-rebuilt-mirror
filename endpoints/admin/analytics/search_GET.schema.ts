import { z } from "zod";
import { searchReportPreset, validateSearchReportRange, type SearchReportRange } from "../../../helpers/searchReportDateRange";
export const schema = z.object({
  days: z.coerce.number().refine(n => [1, 7, 30, 90].includes(n)).default(30),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
}).superRefine((value, ctx) => {
  if (value.startDate !== undefined || value.endDate !== undefined) {
    const message = validateSearchReportRange({ startDate: value.startDate ?? "", endDate: value.endDate ?? "" });
    if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, message, path: ["startDate"] });
  }
});
export type InputType = z.input<typeof schema>;
export function resolveSearchReportRange(value: z.output<typeof schema>): SearchReportRange {
  if (value.startDate && value.endDate) return { startDate: value.startDate, endDate: value.endDate };
  return searchReportPreset(value.days === 1 ? "today" : String(value.days) as "7" | "30" | "90");
}
export type OutputType = {
  days: number; total: number; hidden: number; firstDay: string | null;
  startDate: string; endDate: string;
  queryTotal: number; groupedTotal: number; firstQueryDay: string | null;
  daily: { date: string; count: number }[];
  queries: { query: string; count: number }[];
  topics: { topic: string; count: number }[];
};
export async function getSearchReport(range: number | SearchReportRange): Promise<OutputType> {
  const params = new URLSearchParams(typeof range === "number" ? { days: String(range) } : { startDate: range.startDate, endDate: range.endDate });
  const res = await fetch("/_api/admin/analytics/search?" + params.toString());
  if (!res.ok) throw new Error("Unable to load search insights.");
  return res.json();
}
