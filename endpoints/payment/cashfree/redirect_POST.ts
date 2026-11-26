import { schema } from "./redirect_POST.schema";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";
import { cashfreeCheckoutPage, cashfreeFailurePage, htmlResponse } from "../../../helpers/cashfreeRedirectPage";

/**
 * The site's Content Security Policy only lets app pages post forms to our own origin, and
 * Cashfree's SDK opens checkout (popup or redirect) by posting a form to cashfree.com.
 * Endpoint responses are served without that policy, so the SDK runs here instead; the page
 * itself is helpers/cashfreeRedirectPage.
 */
export async function handle(request: Request) {
  try {
    await getServerUserSession(request);
    const form = await request.formData();
    const input = schema.parse({ kind: form.get("kind"), sessionId: form.get("sessionId"), mode: form.get("mode") });
    return htmlResponse(cashfreeCheckoutPage(input), 200);
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return htmlResponse(cashfreeFailurePage("Your session has expired. Please sign in again and retry the payment."), 401);
    }
    console.error("Cashfree redirect failed:", error);
    return htmlResponse(cashfreeFailurePage("Please go back and try again."), 400);
  }
}
