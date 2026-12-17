import { z } from "zod";
import superjson from "superjson";
import { schema as resetSchema } from "../password-reset/confirm_POST.schema";

export const schema = z.object({
  currentPassword: z
    .string({ required_error: "Enter your current password" })
    .min(1, "Enter your current password")
    .max(200, "Your current password is not correct"),
  newPassword: resetSchema.shape.password,
});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  success: true;
};

export const postAdminProfileChangePassword = async (
  body: InputType,
  init?: RequestInit
): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/admin/profile/change-password`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};