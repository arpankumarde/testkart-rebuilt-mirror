import { z } from "zod";
import { postAuthRequest } from "../../../helpers/authRequest";
import { User } from "../../../helpers/User";

export const schema = z.object({
  /** From auth/apple/native; valid for 30 minutes. */
  appleTicket: z.string().min(1).max(8000),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { user: User; token: string };

export const postAppleRegister = async (body: InputType, init?: RequestInit): Promise<OutputType> =>
  postAuthRequest<OutputType>(`/_api/auth/apple/register`, schema.parse(body), init);
