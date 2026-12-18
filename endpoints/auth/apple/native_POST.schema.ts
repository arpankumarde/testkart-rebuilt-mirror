import { z } from "zod";
import { postAuthRequest } from "../../../helpers/authRequest";
import { User } from "../../../helpers/User";

export const appleCredentialSchema = z.object({
  identityToken: z.string().min(1).max(8000),
  /** The unhashed nonce; Apple was given its SHA-256. */
  nonce: z.string().min(16).max(200),
  authorizationCode: z.string().max(2000).nullish(),
  /** Apple gives the name only the first time, and only to the app. */
  fullName: z.string().max(200).nullish(),
});

export const schema = appleCredentialSchema;

export type InputType = z.infer<typeof schema>;

export type OutputType =
  | { user: User; token: string }
  | {
      /** Nothing matched and no account was made: ask whether the student already has one. */
      accountNeeded: true;
      appleTicket: string;
      emailHidden: boolean;
    };

export const postAppleNative = async (body: InputType, init?: RequestInit): Promise<OutputType> =>
  postAuthRequest<OutputType>(`/_api/auth/apple/native`, schema.parse(body), init);
