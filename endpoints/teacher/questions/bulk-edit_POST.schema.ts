import { z } from "zod";
import superjson from "superjson";

const id = z.number().int().positive();
const common = {
  packageId: id, sourceItemId: id, sourceSubjectId: id,
  questionIds: z.array(id).min(1).max(1000).refine(ids => new Set(ids).size === ids.length, "Question selection contains duplicates."),
};
export const schema = z.discriminatedUnion("action", [
  z.object({ ...common, action: z.literal("delete") }),
  z.object({ ...common, action: z.literal("move"), targetItemId: id, targetSubjectId: id.nullable() }),
]).superRefine((input, ctx) => {
  if (input.action === "move" && input.sourceItemId === input.targetItemId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["targetItemId"], message: "Choose a different test." });
  }
});
export type InputType = z.infer<typeof schema>;
export type OutputType = { count: number; targetItemId?: number; targetSubjectId?: number };
export async function postBulkQuestionEdit(input: InputType): Promise<OutputType> {
  const res = await fetch("/_api/teacher/questions/bulk-edit", { method: "POST", headers: { "Content-Type": "application/json" }, body: superjson.stringify(schema.parse(input)) });
  const data = superjson.parse<OutputType & { error?: string }>(await res.text());
  if (!res.ok) throw new Error(data.error || "Could not update selected questions.");
  return data;
}