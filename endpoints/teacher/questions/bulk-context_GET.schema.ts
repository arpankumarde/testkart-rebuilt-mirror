import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({ packageId: z.coerce.number().int().positive(), sourceItemId: z.coerce.number().int().positive() });
export type InputType = z.infer<typeof schema>;
export type BulkDestination = { id: number; title: string; hasAttempts: boolean; subjects: { id: number; subjectName: string }[] };
export type OutputType = { allowed: boolean; reason?: string; destinations: BulkDestination[] };
export async function getBulkQuestionContext(input: InputType, init?: RequestInit): Promise<OutputType> {
  const params = new URLSearchParams({ packageId: String(input.packageId), sourceItemId: String(input.sourceItemId) });
  const res = await fetch("/_api/teacher/questions/bulk-context?" + params, init);
  const data = superjson.parse<OutputType & { error?: string }>(await res.text());
  if (!res.ok) throw new Error(data.error || "Could not load bulk question actions.");
  return data;
}