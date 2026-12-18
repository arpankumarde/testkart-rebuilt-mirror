import { z } from "zod";

/** TeachApp's app/events reads this answer; change both sides together. */
export const schema = z.object({ eventId: z.coerce.number().int().positive() });

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  registration: { name: string; email: string; phone: string; createdAt: Date } | null;
  /** Only for a registered student, and only once the teacher has added it. */
  joinUrl: string | null;
};