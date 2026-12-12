import { z } from "zod";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

/** sent is false when there was nothing to tell: the domain works again, the plan ended or the email cannot be used. */
export type OutputType = { sent: boolean };