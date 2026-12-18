import { z } from "zod";
import superjson from "superjson";
import { schema, type InputType, type OutputType } from "./link_POST.schema";
import { connectAppleIdentity } from "../../../helpers/appleAccount";
import {
  AppleSignInError,
  exchangeAppleCode,
  readAppleTicket,
  verifyAppleIdentityToken,
  type AppleIdentity,
} from "../../../helpers/appleAuth";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";

const fail = (error: string, status: number) => new Response(superjson.stringify({ error }), { status });

async function readIdentity(input: InputType): Promise<AppleIdentity> {
  if ("appleTicket" in input) {
    const ticket = await readAppleTicket(input.appleTicket);
    if (!ticket) throw new AppleSignInError("This Apple sign-in has expired. Connect Apple from your profile instead.");
    return ticket;
  }
  const verified = await verifyAppleIdentityToken(input.identityToken, input.nonce);
  return { ...verified, refreshToken: await exchangeAppleCode(input.authorizationCode) };
}

/** Connects Apple to the signed-in student. The account's email stays as it is. */
export async function handle(request: Request) {
  try {
    const { user, impersonatorAdminId } = await getServerUserSession(request);
    if (user.role !== "student" || impersonatorAdminId != null) {
      return fail("Apple can only be connected to your own student account.", 403);
    }
    const identity = await readIdentity(schema.parse(superjson.parse(await request.text())));
    const result = await connectAppleIdentity(user.id, identity);
    if (result === "in_use") {
      return fail(
        "This Apple ID already opens another Testkart account that has purchases or activity. Please contact support and we will help you bring them together.",
        409
      );
    }
    if (result === "different_apple_id") {
      return fail("Another Apple ID is already connected to this account. Please contact support to change it.", 409);
    }
    return new Response(superjson.stringify({ connected: true } satisfies OutputType));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) return fail("Not authenticated", 401);
    if (error instanceof AppleSignInError) return fail(error.message, 400);
    if (error instanceof z.ZodError) return fail("Invalid request.", 400);
    console.error("Connecting Apple failed:", error);
    return fail("We couldn't connect Apple. Please try again.", 500);
  }
}
