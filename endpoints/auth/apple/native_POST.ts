import { z } from "zod";
import superjson from "superjson";
import { schema, type OutputType } from "./native_POST.schema";
import { getAccountBlockMessage } from "../../../helpers/accountSuspension";
import { findAppleAccount, saveAppleIdentity } from "../../../helpers/appleAccount";
import {
  AppleSignInError,
  createAppleTicket,
  exchangeAppleCode,
  verifyAppleIdentityToken,
  type AppleIdentity,
} from "../../../helpers/appleAuth";
import { findLoginAccounts, resolveLogin, startLoginSession } from "../../../helpers/loginAccount";

const fail = (error: string, status: number) => new Response(superjson.stringify({ error }), { status });

/**
 * Signs in with Apple from the iPhone app. Finds the account by Apple's user id, then by the verified
 * email. When neither matches (a hidden email never does) it makes no account: the app asks whether the
 * student already has one, then calls auth/apple/register or, once signed in, auth/apple/link.
 */
export async function handle(request: Request) {
  try {
    const input = schema.parse(superjson.parse(await request.text()));
    const verified = await verifyAppleIdentityToken(input.identityToken, input.nonce);
    const identity: AppleIdentity = { ...verified, refreshToken: await exchangeAppleCode(input.authorizationCode) };

    let account = await findAppleAccount(identity.appleUserId);
    if (!account && identity.email) {
      const resolution = resolveLogin(await findLoginAccounts({ email: identity.email }, "student"), false);
      if (resolution.kind === "existing") account = resolution.account;
    }

    if (!account) {
      return new Response(
        superjson.stringify({
          accountNeeded: true,
          appleTicket: await createAppleTicket({ ...identity, fullName: input.fullName?.trim() || null }),
          emailHidden: identity.isPrivateEmail,
        } satisfies OutputType)
      );
    }

    const blockedMessage = await getAccountBlockMessage(account.id);
    if (blockedMessage) return fail(blockedMessage, 403);
    await saveAppleIdentity(account.id, identity);
    return await startLoginSession(request, account, "login", "apple");
  } catch (error) {
    if (error instanceof AppleSignInError) return fail(error.message, 400);
    if (error instanceof z.ZodError) return fail("Invalid request.", 400);
    console.error("Apple sign-in failed:", error);
    return fail("We couldn't complete sign-in. Please try again.", 500);
  }
}
