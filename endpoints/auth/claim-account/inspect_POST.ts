import superjson from "superjson";
import { schema, OutputType } from "./inspect_POST.schema";
import { CLAIM_LINK_UNUSABLE, readClaimLink } from "../../../helpers/importedAccountClaims";
import { maskEmail, maskPhone } from "../../../helpers/organizationClaim";

const json = (body: unknown, status = 200) =>
  new Response(superjson.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

/** What /claim-account shows before the button is pressed. Changes nothing. */
export async function handle(request: Request): Promise<Response> {
  try {
    const input = schema.safeParse(superjson.parse(await request.text()));
    const account = input.success ? await readClaimLink(input.data.token) : null;
    if (!account) return json({ valid: false, message: CLAIM_LINK_UNUSABLE } satisfies OutputType);
    return json({
      valid: true,
      displayName: account.displayName,
      email: maskEmail(account.email),
      mobile: account.mobileNumber ? maskPhone(account.mobileNumber) : null,
    } satisfies OutputType);
  } catch (error) {
    console.error("Error checking a claim link:", error);
    return json({ error: "Could not check this link. Try again." }, 500);
  }
}