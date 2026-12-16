import { z } from "zod";
const topic = z.object({ exam: z.string().max(40), subject: z.string().max(40), resource: z.string().max(40) }).strict();
export const schema = z.object({ entries: z.array(z.object({topic, count: z.number().int().min(1).max(20)}).strict()).min(1).max(20) }).strict()
  .refine(x => x.entries.reduce((n, y) => n + y.count, 0) <= 20);
export type InputType = z.infer<typeof schema>;
export type OutputType = { ok: boolean };
