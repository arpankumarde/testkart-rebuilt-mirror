import { Transaction } from "kysely";
import { DB } from "./schema";

/**
 * The end date one plan period after a renewal charge. An early or on-time charge
 * extends from the current end date; a late one starts the new period on the day
 * it was paid, since the overdue days ran on the free plan's fee.
 */
export function renewedEndDate(currentEnd: Date | string | null, durationDays: number, paidAt: Date = new Date()): Date {
  const end = currentEnd ? new Date(currentEnd) : null;
  const from = end && end > paidAt ? end : new Date(paidAt);
  from.setDate(from.getDate() + durationDays);
  return from;
}

/**
 * Applies a confirmed autopay renewal charge to the subscription it was taken
 * for: extends the existing row by one plan period, matching a charge captured
 * in subscriptionRenew. New paid plans go through activatePaidSubscription.
 */
export async function extendRenewedSubscription(
  subscriptionId: number,
  teacherId: number,
  trx: Transaction<DB>
) {
  const subscription = await trx
    .selectFrom("teacherSubscriptions")
    .innerJoin("subscriptionPlans", "subscriptionPlans.id", "teacherSubscriptions.planId")
    .select(["teacherSubscriptions.endDate", "subscriptionPlans.durationDays"])
    .where("teacherSubscriptions.id", "=", subscriptionId)
    .where("teacherSubscriptions.teacherId", "=", teacherId)
    .executeTakeFirst();

  if (!subscription) {
    console.warn(`[extendRenewedSubscription] Subscription ${subscriptionId} for teacher ${teacherId} not found.`);
    return;
  }

  const now = new Date();
  const newEndDate = renewedEndDate(subscription.endDate, subscription.durationDays, now);

  await trx
    .updateTable("teacherSubscriptions")
    .set({
      endDate: newEndDate,
      lastChargeDate: now,
      nextChargeDate: newEndDate,
      preDebitSentAt: null,
    })
    .where("id", "=", subscriptionId)
    .execute();

  await trx
    .updateTable("teachers")
    .set({ isVerified: true })
    .where("id", "=", teacherId)
    .execute();
}
