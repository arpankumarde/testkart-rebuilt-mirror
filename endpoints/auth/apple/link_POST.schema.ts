import { z } from "zod";
import { postAuthRequest } from "../../../helpers/authRequest";
import { appleCredentialSchema } from "./native_POST.schema";

/** Either the ticket from a sign-in that matched no account, or a fresh Apple credential. */
export const schema = z.union([z.object({ appleTicket: z.string().min(1).max(8000) }), appleCredentialSchema]);

export type InputType = z.infer<typeof schema>;

export type OutputType = { connected: true };

export const postAppleLink = async (body: InputType, init?: RequestInit): Promise<OutputType> =>
  postAuthRequest<OutputType>(`/_api/auth/apple/link`, schema.parse(body), init);
