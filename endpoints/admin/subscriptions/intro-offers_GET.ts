import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { ADMIN_OFFER_CYCLES } from "../../../helpers/teacherIntroOffer";
import { OutputType, IntroOfferStatus } from "./intro-offers_GET.schema";

const cycleOf = (billingCycle: string) => (billingCycle === "yearly" ? "yearly" : "quarterly") as "quarterly" | "yearly";

export async function handle(request: Request) {
  try {
    await getAdminServerSessionOrThrow(request);
    const now = new Date();

    const [rows, plans] = await Promise.all([
      db
        .selectFrom("teacherIntroOffers as o")
        .innerJoin("teachers as t", "t.id", "o.teacherId")
        .innerJoin("subscriptionPlans as p", "p.id", "o.planId")
        .select([
          "o.id",
          "o.teacherId",
          "t.displayName as teacherName",
          "t.email as teacherEmail",
          "o.planId",
          "p.name as planName",
          "p.price as planPrice",
          "p.billingCycle as planCycle",
          "o.price",
          "o.expiresAt",
          "o.createdAt",
          "o.grantedBy",
          "o.note",
          "o.usedAt",
          "o.revokedAt",
          "o.revokedBy",
        ])
        .orderBy("o.createdAt", "desc")
        .limit(200)
        .execute(),
      db
        .selectFrom("subscriptionPlans")
        .select(["id", "name", "price", "billingCycle"])
        .where("isActive", "=", true)
        .where("billingCycle", "in", [...ADMIN_OFFER_CYCLES])
        .orderBy("billingCycle", "asc")
        .orderBy("price", "asc")
        .execute(),
    ]);

    const statusOf = (row: (typeof rows)[number]): IntroOfferStatus =>
      row.usedAt ? "used" : row.revokedAt ? "revoked" : new Date(row.expiresAt) <= now ? "expired" : "open";

    return new Response(
      superjson.stringify({
        offers: rows.map((row) => ({
          ...row,
          teacherName: row.teacherName ?? "Teacher",
          planPrice: Number(row.planPrice),
          planCycle: cycleOf(row.planCycle),
          price: Number(row.price),
          status: statusOf(row),
        })),
        plans: plans.map((plan) => ({ id: plan.id, name: plan.name, price: Number(plan.price), billingCycle: cycleOf(plan.billingCycle) })),
      } satisfies OutputType)
    );
  } catch (error) {
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not load offers" }),
      { status: 400 }
    );
  }
}