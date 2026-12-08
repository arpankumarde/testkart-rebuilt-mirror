import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { ADMIN_OFFER_CYCLES } from "../../../helpers/teacherIntroOffer";
import { schema, OutputType } from "./intro-offer-grant_POST.schema";

const formatRupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/*
 * Gives a teacher a first month on a quarterly or yearly plan at a chosen price (see
 * helpers/teacherIntroOffer). A teacher holds at most one open offer, so a new
 * one replaces the earlier unused one. Refused while the teacher's autopay is
 * running, so a second sign-up cannot leave them with two mandates.
 */
export async function handle(request: Request) {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const now = new Date();

    const result = await db.transaction().execute(async (trx) => {
      const teacher = await trx
        .selectFrom("teachers")
        .select(["id", "displayName"])
        .where("id", "=", input.teacherId)
        .executeTakeFirst();
      if (!teacher) throw new Error("Teacher not found.");

      const plan = await trx
        .selectFrom("subscriptionPlans")
        .select(["id", "name", "price", "billingCycle", "isActive"])
        .where("id", "=", input.planId)
        .executeTakeFirst();
      if (!plan || !plan.isActive || !(ADMIN_OFFER_CYCLES as readonly string[]).includes(plan.billingCycle)) {
        throw new Error("Pick a quarterly or yearly plan that is on sale.");
      }
      const planPrice = Number(plan.price);
      if (input.price >= planPrice) {
        throw new Error(
          `The first-month price must be below the plan's ${formatRupees(planPrice)} a ${plan.billingCycle === "yearly" ? "year" : "quarter"}.`
        );
      }

      const running = await trx
        .selectFrom("teacherSubscriptions as s")
        .innerJoin("subscriptionPlans as p", "p.id", "s.planId")
        .select(["s.planId", "s.autoRenew", "s.mandateStatus", "s.endDate", "p.name"])
        .where("s.teacherId", "=", input.teacherId)
        .where("s.status", "=", "active")
        .where("s.endDate", ">", now)
        .where("p.price", ">", "0")
        .execute();
      if (running.some((s) => s.autoRenew && s.mandateStatus === "active")) {
        throw new Error("This teacher's autopay is still on. Stop their autopay first, then give the offer.");
      }
      const samePlan = running.find((s) => s.planId === plan.id);
      if (samePlan) {
        throw new Error(
          `This teacher is already on ${samePlan.name} until ${new Date(samePlan.endDate!).toLocaleDateString("en-IN")}. Give the offer after it ends.`
        );
      }

      const replaced = await trx
        .updateTable("teacherIntroOffers")
        .set({ revokedAt: now, revokedBy: `${admin.fullName} (replaced)` })
        .where("teacherId", "=", input.teacherId)
        .where("revokedAt", "is", null)
        .where("usedAt", "is", null)
        .returning("id")
        .executeTakeFirst();

      const inserted = await trx
        .insertInto("teacherIntroOffers")
        .values({
          teacherId: input.teacherId,
          planId: plan.id,
          price: input.price.toFixed(2),
          expiresAt: new Date(now.getTime() + input.validDays * 24 * 60 * 60 * 1000),
          note: input.note || null,
          grantedBy: admin.fullName,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      return { offerId: inserted.id, replacedOfferId: replaced?.id ?? null };
    });

    return new Response(superjson.stringify(result satisfies OutputType));
  } catch (error) {
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not give the offer." }),
      { status: 400 }
    );
  }
}