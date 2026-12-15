import { z } from "zod";

/** A message from a website's Contact page. TeachApp's app/contact/actions.ts sends the same fields. */
export const schema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100, "Use a shorter name."),
  email: z.string().trim().email("Enter a valid email address.").max(254, "Enter a valid email address."),
  phone: z.string().trim().max(20, "Enter a valid phone number.").regex(/^\+?[\d\s()-]*$/, "Enter a valid phone number."),
  message: z.string().trim().min(10, "Write a little more, at least 10 characters.").max(3000, "Keep your message under 3,000 characters."),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { sent: true };
