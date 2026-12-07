import { z } from "zod";
import superjson from "superjson";

export const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("contacted"),
    id: z.number().int().positive(),
    adminNote: z.string().trim().max(2000).optional(),
  }),
  z.object({
    action: z.literal("reject"),
    id: z.number().int().positive(),
    adminNote: z.string().trim().max(2000).optional(),
  }),
  z.object({
    action: z.literal("approve"),
    id: z.number().int().positive(),
    price: z.number().positive().max(10_000_000),
    billingCycle: z.enum(["quarterly", "yearly"]),
    platformFeePercentage: z.number().min(0).max(100),
    adminNote: z.string().trim().max(2000).optional(),
  }),
]);

export type InputType = z.infer<typeof schema>;

export type OutputType = { id: number; status: "contacted" | "rejected" | "approved"; planId: number | null };

export const postAdminBusinessApplicationUpdate = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/admin/business-applications/update`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};