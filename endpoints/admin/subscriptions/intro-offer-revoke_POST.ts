import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { schema, OutputType } from "./intro-offer-revoke_POST.schema";

export async function handle(request: Request) {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    const input = schema.parse(superjson.parse(await request.text()));

    const updated = await db
      .updateTable("teacherIntroOffers")
      .set({ revokedAt: new Date(), revokedBy: admin.fullName })
      .where("id", "=", input.offerId)
      .where("revokedAt", "is", null)
      .where("usedAt", "is", null)
      .returning("id")
      .executeTakeFirst();
    if (!updated) throw new Error("This offer is already used or withdrawn.");

    return new Response(superjson.stringify({ success: true } satisfies OutputType));
  } catch (error) {
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not withdraw the offer." }),
      { status: 400 }
    );
  }
}