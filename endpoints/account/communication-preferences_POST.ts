import { sql } from "kysely";
import superjson from "superjson";
import { ZodError } from "zod";
import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import {
  allPromotionalLists,
  isPreferenceRole,
  promotionalLists,
  promotionalPreferencesFromOptOuts,
} from "../../helpers/communicationPreferences";
import { recordFunnelEvent } from "../../helpers/recordFunnelEvent";
import { schema, OutputType } from "./communication-preferences_POST.schema";

const NOTICE_VERSION = "2026-11-28";

/**
 * Turns one promotional channel on or off for the signed-in student or teacher.
 * Off writes an email_unsubscribes row for each of the channel's lists, on
 * deletes them (helpers/communicationPreferences holds the mapping). Service
 * and transactional messages are unaffected - they have no switch.
 *
 * WhatsApp also mirrors into marketing_consents for a student, because
 * helpers/autopilotChannels blocks on a declined row there as well as on the
 * list - without the mirror, switching back on would not clear an earlier STOP.
 * That table references students, so a teacher gets the list row only.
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

    const input = schema.parse(superjson.parse(await request.text()));
    const lists = [...promotionalLists(user.role, input.channel)];

    if (input.enabled) {
      await db.deleteFrom("emailUnsubscribes").where("userId", "=", user.id).where("list", "in", lists).execute();
    } else {
      await db
        .insertInto("emailUnsubscribes")
        .values(lists.map((list) => ({ userId: user.id, list })))
        .onConflict((oc) => oc.columns(["userId", "list"]).doNothing())
        .execute();
      await recordFunnelEvent({
        event: "unsubscribed",
        request,
        userId: user.id,
        props: { channel: input.channel, source: "communication_preferences" },
      });
    }

    if (input.channel === "whatsapp" && user.role === "student") {
      await db
        .insertInto("marketingConsents")
        .values({
          userId: user.id,
          channel: "whatsapp",
          granted: input.enabled,
          source: "communication_preferences",
          noticeVersion: NOTICE_VERSION,
        })
        .onConflict((oc) =>
          oc.columns(["userId", "channel"]).doUpdateSet({
            granted: input.enabled,
            source: "communication_preferences",
            noticeVersion: NOTICE_VERSION,
            decidedAt: sql`now()`,
          })
        )
        .execute();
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
    if (error instanceof ZodError || error instanceof SyntaxError) {
      return new Response(superjson.stringify({ error: "That is not a channel we can change." }), { status: 400 });
    }
    console.error("Error saving communication preferences:", error);
    const message = error instanceof Error ? error.message : "Could not save your communication preferences.";
    return new Response(superjson.stringify({ error: message }), { status: 500 });
  }
}
