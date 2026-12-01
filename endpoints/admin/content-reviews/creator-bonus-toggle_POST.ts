import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { setCreatorBonusActive } from "../../../helpers/teacherCampaign";
import { schema, type OutputType } from "./creator-bonus-toggle_POST.schema";

/* Switch the Creator Bonus on or off for every teacher. */
export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);
  } catch (error) {
    const notSignedIn = error instanceof Error && error.name === "NotAuthenticatedError";
    return new Response(superjson.stringify({ error: notSignedIn ? "Not authenticated" : "Access denied" }), {
      status: notSignedIn ? 401 : 403,
    });
  }

  const parsed = schema.safeParse(superjson.parse(await request.text()));
  if (!parsed.success) {
    return new Response(superjson.stringify({ error: "Invalid request" }), { status: 400 });
  }
  const { active } = parsed.data;

  try {
    await setCreatorBonusActive(db, active);
    const message = active
      ? "The Creator Bonus is on. Teachers can claim it again; their menus pick it up within 24 hours."
      : "The Creator Bonus is off. New claims are refused; waiting claims can still be decided.";
    return new Response(superjson.stringify({ success: true, active, message } satisfies OutputType));
  } catch (error) {
    console.error("Error switching the Creator Bonus:", error);
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not save. Try again." }),
      { status: 400 }
    );
  }
}