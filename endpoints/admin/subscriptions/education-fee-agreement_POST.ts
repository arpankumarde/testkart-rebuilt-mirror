import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { schema } from "./education-fee-agreement_POST.schema";
import { getEducationAgreementSubscription } from "../../../helpers/getEducationAgreementSubscription";
import { endOfAgreementDay } from "../../../helpers/educationAgreementExpiry";
export async function handle(request: Request) {
  try {
    await getAdminServerSessionOrThrow(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const currentSubscription = input.expiryMode === "subscription" ? await getEducationAgreementSubscription(input.teacherId) : null;
    if (input.expiryMode === "subscription" && !currentSubscription) {
      return new Response(superjson.stringify({ error: "This teacher does not have an active paid subscription term." }), { status: 400 });
    }
    if (currentSubscription && (currentSubscription.id !== input.subscriptionId || currentSubscription.endDate.toISOString() !== input.subscriptionEndsAt)) {
      return new Response(superjson.stringify({ error: "The paid term changed. Reopen the editor to load the latest subscription." }), { status: 409 });
    }
    const expiresAt = input.expiryMode === "date" ? endOfAgreementDay(input.endDate!) : currentSubscription?.endDate ?? null;
    // Standalone course and study-note marketplace agreements only. Website/app is reference only.
    await db.insertInto("teacherEducationFeeAgreements").values({ teacherId: input.teacherId,
      marketplaceRate: input.marketplace, websiteAppRate: input.websiteApp, note: input.note,
      expiryMode: input.expiryMode, expiresAt, subscriptionId: currentSubscription?.id ?? null,
      websiteApproved: input.websiteApproved, appApproved: input.appApproved }).execute();
    return new Response(superjson.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
  } catch {
    return new Response(superjson.stringify({ error: "Could not save agreement. Check the teacher and rates." }), { status: 400 });
  }
}