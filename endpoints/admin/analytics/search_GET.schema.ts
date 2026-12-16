import { z } from "zod";
export const schema = z.object({ days: z.coerce.number().refine(n => [7, 30, 90].includes(n)).default(30) });
export type InputType = z.input<typeof schema>;
export type OutputType = {
  days: number; total: number; hidden: number; firstDay: string | null;
  daily: { date: string; count: number }[];
  topics: { topic: string; count: number }[];
};
export async function getSearchReport(days: number): Promise<OutputType> {
  const res = await fetch(`/_api/admin/analytics/search?days=${days}`);
  if (!res.ok) throw new Error("Unable to load search insights.");
  return res.json();
}
