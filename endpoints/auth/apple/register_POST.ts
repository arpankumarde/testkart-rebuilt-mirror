import { z } from "zod";
import superjson from "superjson";
import { schema } from "./register_POST.schema";
import { db } from "../../../helpers/db";
import { updateAccount } from "../../../helpers/accountRows";
import { getAccountBlockMessage } from "../../../helpers/accountSuspension";
import { allAccounts } from "../../../helpers/allAccounts";
import { findAppleAccount, saveAppleIdentity } from "../../../helpers/appleAccount";
import { readAppleTicket } from "../../../helpers/appleAuth";
import { displayNameProblem } from "../../../helpers/isPlaceholderDisplayName";
import { createLoginAccount, startLoginSession } from "../../../helpers/loginAccount";

const fail = (error: string, status: number) => new Response(superjson.stringify({ error }), { status });

/** Makes a student account after auth/apple/native matched nothing and the student said they have none. */
export async function handle(request: Request) {
  try {
    const { appleTicket } = schema.parse(superjson.parse(await request.text()));
    const ticket = await readAppleTicket(appleTicket);
    if (!ticket) return fail("This sign-in has expired. Please continue with Apple again.", 400);

    // A repeated tap: the first one already made the account.
    const existing = await findAppleAccount(ticket.appleUserId);
    if (existing) {
      const blockedMessage = await getAccountBlockMessage(existing.id);
      if (blockedMessage) return fail(blockedMessage, 403);
      return await startLoginSession(request, existing, "login", "apple");
    }

    if (!ticket.email) {
      return fail("Apple did not share an email address. Please sign up with your mobile number or email.", 409);
    }
    const emailHolder = await db
      .selectFrom(allAccounts(db).as("account"))
      .select("id")
      .where("email", "=", ticket.email)
      .where("role", "=", "student")
      .executeTakeFirst();
    if (emailHolder) {
      return fail(
        "This email is on an account that has not verified it yet. Please sign in with your mobile number.",
        409
      );
    }

    const account = await createLoginAccount("student", { email: ticket.email });
    await saveAppleIdentity(account.id, ticket);
    if (ticket.fullName && !displayNameProblem(ticket.fullName)) {
      await updateAccount(db, "student", account.id, { displayName: ticket.fullName });
      account.displayName = ticket.fullName;
    }
    return await startLoginSession(request, account, "signup", "apple");
  } catch (error) {
    if (error instanceof z.ZodError) return fail("Invalid request.", 400);
    console.error("Apple sign-up failed:", error);
    return fail("We couldn't create your account. Please try again.", 500);
  }
}
