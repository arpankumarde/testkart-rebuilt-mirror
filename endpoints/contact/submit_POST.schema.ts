import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  email: z.string().email("Invalid email address").max(255),
  phone: z
    .union([z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"), z.literal("")])
    .optional(),
  subject: z.string().max(255).optional(),
  source: z.literal("white-label").optional(),
  salesRequested:z.boolean().optional(),
  message: z.string().min(1, "Message is required").max(5000),
  turnstileToken: z.string().max(4096).optional(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  success: boolean;
  submissionId: number;
};

export const postContactSubmit = async (
  body: InputType,
  init?: RequestInit
): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/contact/submit`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const responseJson = superjson.parse(await result.text());

  if (!result.ok) {
    const errorObject = responseJson as { error: string };
    throw new Error(errorObject.error || "Failed to submit contact form");
  }

  return responseJson as OutputType;
};
