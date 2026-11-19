import superjson from "superjson";
import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import {
  allPromotionalLists,
  isPreferenceRole,
  promotionalPreferencesFromOptOuts,
} from "../../helpers/communicationPreferences";
import { OutputType } from "./communication-preferences_GET.schema";

/**
 * The signed-in student's or teacher's promotional switches, read from
 * email_unsubscribes (see helpers/communicationPreferences). Service and
 * transactional email and SMS are always on, so they are not reported here.
 */
export async function handle(request: Request): Promise<Response> {
  try {
    const { user } = await getServerUserSession(request);
    if (!isPreferenceRole(user.role)) {
      return new Response(
        superjson.stringify({ error: "Communication preferences are for student and teacher accounts." }),
        { status: 403 }
      );
    }

    const rows = await db
      .selectFrom("emailUnsubscribes")
      .select("list")
      .where("userId", "=", user.id)
      .where("list", "in", allPromotionalLists(user.role))
      .execute();

    const output: OutputType = {
      promotional: promotionalPreferencesFromOptOuts(
        user.role,
        rows.map((row) => row.list)
      ),
      role: user.role,
      hasMobileNumber: Boolean(user.mobileNumber),
    };

    return new Response(superjson.stringify(output));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: "Not authenticated" }), { status: 401 });
    }
    console.error("Error loading communication preferences:", error);
    const message = error instanceof Error ? error.message : "Could not load your communication preferences.";
    return new Response(superjson.stringify({ error: message }), { status: 500 });
  }
}
