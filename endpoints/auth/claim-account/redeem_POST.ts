import superjson from "superjson";
import { schema } from "./redeem_POST.schema";
import { getAccountBlockMessage } from "../../../helpers/accountSuspension";
import { CLAIM_LINK_UNUSABLE, claimImportedAccount, readClaimLink } from "../../../helpers/importedAccountClaims";
import { startLoginSession } from "../../../helpers/loginAccount";

const fail = (error: string, status: number) =>
  new Response(superjson.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

/** Claims an imported account from its emailed link: verifies the email and signs the browser in. */
export async function handle(request: Request): Promise<Response> {
  try {
    const input = schema.safeParse(superjson.parse(await request.text()));
    const linked = input.success ? await readClaimLink(input.data.token) : null;
    if (!linked) return fail(CLAIM_LINK_UNUSABLE, 400);

    const blockedMessage = await getAccountBlockMessage(linked.id);
    if (blockedMessage) return fail(blockedMessage, 403);

    const account = await claimImportedAccount({ userId: linked.id, email: linked.email }, "email_link");
    if (!account) return fail(CLAIM_LINK_UNUSABLE, 400);

    const response = await startLoginSession(request, account, "login", "claim_link");
    response.headers.set("Content-Type", "application/json");
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("Error claiming an account:", error);
    return fail("Could not claim the account. Try again.", 500);
  }
}