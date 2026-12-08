import { Kysely, Transaction } from "kysely";
import { db } from "./db";
import { DB } from "./schema";

/**
 * Intro offer: a teacher's first-ever paid autopay sign-up to Starter or
 * Individual quarterly is charged a fixed intro price for the first month
 * (INTRO_PERIOD_DAYS in helpers/subscriptionCycle): ₹1 for Starter, ₹199 for
 * Individual. The mandate is authorized up to the plan's mandate limit, so the
 * renewal job charges the full quarterly price at the end of the month and
 * every quarter after, without any special-casing there.
 *
 * The offer never stacks with a promo code: when it applies, the first charge
 * is exactly the plan's intro price, any code is ignored and not redeemed, and
 * renewals are the full plan price. Every surface (plan cards, confirm dialog,
 * promo check, mandate creation) decides eligibility and price through the
 * helpers in this file.
 *
 * Admin offers (teacher_intro_offers): an admin can give one teacher a first
 * month on a quarterly or yearly plan (both registered as ADHOC mandates) at a
 * price of their choosing, whether or not the teacher has paid before. An open
 * offer (not revoked, not used, not expired)
 * wins over the normal rule for its plan. It is marked used when the payment
 * activates (markAdminIntroOfferUsed), so each offer covers one sign-up and
 * admin can give the same teacher another one later.
 */
const INTRO_OFFER_PRICES: Record<string, number> = {
  "Starter Plan": 1,
  "Individual Plan": 199,
};

export const INTRO_OFFER_PROMO_CONFLICT =
  "Your first-month offer already applies to this plan, so a promo code can't be added to it.";

/** The first-month price for this plan, or null when the plan has no intro offer. */
export function introOfferPriceFor(planName: string, billingCycle: string): number | null {
  if (billingCycle !== "quarterly") return null;
  return INTRO_OFFER_PRICES[planName] ?? null;
}

export function planQualifiesForIntroOffer(planName: string, billingCycle: string): boolean {
  return introOfferPriceFor(planName, billingCycle) !== null;
}

type Executor = Transaction<DB> | Kysely<DB>;

/** Periods an admin first-month offer may be given on: those whose mandate is ADHOC. */
export const ADMIN_OFFER_CYCLES = ["quarterly", "yearly"] as const;
const isAdminOfferCycle = (billingCycle: string) => (ADMIN_OFFER_CYCLES as readonly string[]).includes(billingCycle);

/** The teacher's open admin offers: not revoked, not used, not expired. */
export async function openAdminIntroOffers(
  teacherId: number,
  executor: Executor = db
): Promise<{ id: number; planId: number; price: number }[]> {
  const rows = await executor
    .selectFrom("teacherIntroOffers")
    .select(["id", "planId", "price"])
    .where("teacherId", "=", teacherId)
    .where("revokedAt", "is", null)
    .where("usedAt", "is", null)
    .where("expiresAt", ">", new Date())
    .execute();
  return rows.map((row) => ({ id: row.id, planId: row.planId, price: Number(row.price) }));
}

/**
 * Marks the teacher's open admin offer for this plan as used by this payment.
 * Expiry is not checked, so a checkout started before the offer expired still
 * closes it.
 */
export async function markAdminIntroOfferUsed(
  trx: Transaction<DB>,
  params: { teacherId: number; planId: number; transactionId: number; amount: string }
): Promise<void> {
  await trx
    .updateTable("teacherIntroOffers")
    .set({ usedAt: new Date(), usedTransactionId: params.transactionId })
    .where("teacherId", "=", params.teacherId)
    .where("planId", "=", params.planId)
    .where("price", "=", params.amount)
    .where("revokedAt", "is", null)
    .where("usedAt", "is", null)
    .execute();
}

/**
 * Launch promo: for two weeks after launch, the intro offer was also open to a
 * teacher who had a paid plan before but isn't on an active one right now
 * (lapsed, cancelled or expired) — not just a teacher who never paid at all.
 * After this date, eligibility automatically reverts to "never had any paid
 * subscription, ever" (the normal, permanent rule below).
 */
const LAUNCH_PROMO_ENDS_AT = new Date("2026-11-01T00:00:00+05:30");

/**
 * Normal rule: true if this teacher has never had a paid (price > 0)
 * subscription row of any status. Checked regardless of status so cancelling
 * and resubscribing cannot be used to claim the intro price more than once.
 *
 * During the launch promo window above, this is relaxed to: true if the
 * teacher has no currently ACTIVE paid subscription — a lapsed past
 * subscriber qualifies again, but someone already on a paid plan does not.
 */
export async function isEligibleForIntroOffer(
  teacherId: number,
  trx?: Transaction<DB> | Kysely<DB>
): Promise<boolean> {
  const queryBuilder = trx ?? db;
  const now = new Date();

  if (now <= LAUNCH_PROMO_ENDS_AT) {
    const activePaidSubscription = await queryBuilder
      .selectFrom("teacherSubscriptions")
      .innerJoin("subscriptionPlans", "subscriptionPlans.id", "teacherSubscriptions.planId")
      .select("teacherSubscriptions.id")
      .where("teacherSubscriptions.teacherId", "=", teacherId)
      .where("teacherSubscriptions.status", "=", "active")
      .where("teacherSubscriptions.endDate", ">", now)
      .where("subscriptionPlans.price", ">", "0")
      .limit(1)
      .executeTakeFirst();
    return !activePaidSubscription;
  }

  const priorPaidSubscription = await queryBuilder
    .selectFrom("teacherSubscriptions")
    .innerJoin("subscriptionPlans", "subscriptionPlans.id", "teacherSubscriptions.planId")
    .select("teacherSubscriptions.id")
    .where("teacherSubscriptions.teacherId", "=", teacherId)
    .where("subscriptionPlans.price", ">", "0")
    .limit(1)
    .executeTakeFirst();
  return !priorPaidSubscription;
}

/**
 * The first-month price this teacher's autopay sign-up to this plan is charged,
 * or null when the offer does not apply (plan not covered, or teacher not eligible).
 */
export async function introOfferPriceForTeacher(
  plan: { id: number; name: string; billingCycle: string },
  teacherId: number,
  trx?: Transaction<DB> | Kysely<DB>
): Promise<number | null> {
  if (!isAdminOfferCycle(plan.billingCycle)) return null;
  const adminOffer = (await openAdminIntroOffers(teacherId, trx)).find((offer) => offer.planId === plan.id);
  if (adminOffer) return adminOffer.price;
  const price = introOfferPriceFor(plan.name, plan.billingCycle);
  if (price === null) return null;
  return (await isEligibleForIntroOffer(teacherId, trx)) ? price : null;
}

/** True when this teacher's autopay sign-up to this plan is charged its intro price for the first month. */
export async function introOfferAppliesToPlan(
  plan: { id: number; name: string; billingCycle: string },
  teacherId: number,
  trx?: Transaction<DB> | Kysely<DB>
): Promise<boolean> {
  return (await introOfferPriceForTeacher(plan, teacherId, trx)) !== null;
}

/**
 * The active plans this teacher would get at an intro price right now, with
 * that price; an open admin offer replaces the normal price for its plan.
 * Empty outside recurring (autopay) mode, where the offer does not exist.
 */
export async function getIntroOffers(
  teacherId: number,
  paymentMode: string,
  trx?: Transaction<DB> | Kysely<DB>
): Promise<{ planId: number; price: number }[]> {
  if (paymentMode !== "recurring") return [];
  const queryBuilder = trx ?? db;
  const adminOffers = await openAdminIntroOffers(teacherId, queryBuilder);
  const eligible = await isEligibleForIntroOffer(teacherId, queryBuilder);
  if (!eligible && adminOffers.length === 0) return [];
  const plans = await queryBuilder
    .selectFrom("subscriptionPlans")
    .select(["id", "name", "billingCycle"])
    .where("isActive", "=", true)
    .execute();
  return plans.flatMap((plan) => {
    if (!isAdminOfferCycle(plan.billingCycle)) return [];
    const adminOffer = adminOffers.find((offer) => offer.planId === plan.id);
    const price = adminOffer ? adminOffer.price : eligible ? introOfferPriceFor(plan.name, plan.billingCycle) : null;
    return price === null ? [] : [{ planId: plan.id, price }];
  });
}