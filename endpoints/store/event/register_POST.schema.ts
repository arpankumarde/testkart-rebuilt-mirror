import { z } from "zod";
import type { OutputType as RegistrationOutput } from "./registration_GET.schema";

/** The registration form on an event's page. TeachApp's app/events/actions.ts sends the same fields. */
export const schema = z.object({
  eventId: z.number().int().positive(),
  name: z.string().trim().min(2, "Enter your full name.").max(100, "Use a name of 100 characters or less."),
  email: z.string().trim().email("Enter a valid email address.").max(254, "Enter a valid email address."),
  phone: z.string().trim().max(20, "Enter a valid mobile number."),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = RegistrationOutput;