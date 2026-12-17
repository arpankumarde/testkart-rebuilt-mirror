import { db } from "./db";
import { sendPreDebitNotification, executeSITransaction } from "./payuSIApi";
import { extractPayUFailure } from "./extractPayUFailure";
import { sendEmail } from "./sendEmail";
import { sendSubscriptionTransactionNotification } from "./subscriptionTransactionNotification";
import { subscriptionRenewed, subscriptionPaymentFailed, subscriptionCancelled } from "./emailTemplates";
import {
  escapeEmailHtml,
  formatEmailDate,
  formatEmailRupees,
  getBrandedEmailHtml,
} from "./emailBaseTemplate";
import { nanoid } from "nanoid";
import { addDays } from "date-fns";
import { getTeacherAvailableBalance } from "./getTeacherAvailableBalance";
import { lockWallet } from "./walletLock";
import { settlePendingRenewalCharges } from "./settlePendingRenewalCharges";
import {
  newChargeTxnid,
  refreshMandateBeforeRenewal,
  revokeLeftoverMandates,
  syncLiveMandates,
} from "./teacherMandate";
import { effectiveRenewalAmount } from "./subscriptionPromoCodes";
import { inheritedSubscriptionClient } from "./subscriptionClientInfo";
import {
  NOTICE_LEAD_DAYS,
  addDaysToDay,
  dueBefore,
  istDay,
  istDayStart,
  noticeChargeRefusal,
  noticeDebitDate,
  noticesDueBefore,
  noticesVoidBefore,
  noticeWindowEnd,
} from "./renewalNoticeSchedule";
import { MandateDebitMonth, mandateDebitMonth } from "./mandateDebitMonths";
import { renewedEndDate } from "./activateTeacherSubscription";

// A failed month earns one retry in the mandate's next month, not one every month.
const FAILED_MONTH_RETRY_LIMIT_DAYS = 45;

/**
 * The renewal falls in a mandate month whose debit is used (helpers/mandateDebitMonths),
 * so its charge moves to the day the next month opens. After a payment that month is
 * already paid for, so the plan runs to that day too; after a failed debit it does not.
 */
async function holdForMandateMonth(
  sub: { id: number; endDate: Date | null },
  month: MandateDebitMonth,
  options: { earliestDay?: string; clearNotice?: boolean } = {}
): Promise<void> {
  const chargeDay =
    options.earliestDay && options.earliestDay > month.openDay ? options.earliestDay : month.openDay;
  const opensAt = istDayStart(chargeDay);
  const endDate = sub.endDate ? new Date(sub.endDate) : null;
  if (month.usedByFailure && endDate && opensAt > addDays(endDate, FAILED_MONTH_RETRY_LIMIT_DAYS)) {
    console.warn(`[subscriptionRenew] Sub ${sub.id}: next mandate month opens ${month.openDay}, past the retry limit`);
    if (options.clearNotice) {
      await db.updateTable("teacherSubscriptions").set({ preDebitSentAt: null }).where("id", "=", sub.id).execute();
    }
    return;
  }
  // Through the whole charge day, so the plan does not lapse before that morning's charge.
  const coveredUntil = addDays(opensAt, 1);
  const extendPlan = !month.usedByFailure && endDate !== null && endDate < coveredUntil;
  await db
    .updateTable("teacherSubscriptions")
    .set({
      nextChargeDate: opensAt,
      ...(extendPlan ? { endDate: coveredUntil } : {}),
      ...(options.clearNotice ? { preDebitSentAt: null } : {}),
    })
    .where("id", "=", sub.id)
    .execute();
  console.log(
    `[subscriptionRenew] Sub ${sub.id}: this mandate month's debit is used; renewal moved to ${chargeDay}${
      extendPlan ? " and the plan extended to it" : ""
    }`
  );
}

export async function subscriptionRenew(): Promise<void> {
  console.log("[subscriptionRenew] Starting scheduled job...");

  let preDebitsSent = 0;
  let chargesAttempted = 0;
  let chargesSucceeded = 0;
  let chargesFailed = 0;
  let chargesPending = 0;
  let subsExpired = 0;
  let walletRenewals = 0;
  let remindersSent = 0;

  const now = new Date();
  const next24Hours = addDays(now, 1);
  const next72Hours = addDays(now, 3);
  // Autopay notices go out three IST days before the charge and name that day
  // as the debit date; the charge runs on it (helpers/renewalNoticeSchedule).
  const preDebitCutoff = noticeWindowEnd(now);
  const chargeDueCutoff = dueBefore(now);
  const noticeMatured = noticesDueBefore(now);
  const noticeVoid = noticesVoidBefore(now);
  // How long a recurring-mode subscription keeps auto-retrying after it
  // becomes overdue before Phase 3 gives up, downgrades it to the Free plan,
  // and revokes its mandate.
  const RENEWAL_GRACE_PERIOD_DAYS = 30;
  const renewalGraceCutoff = new Date(now.getTime() - RENEWAL_GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000);

  // Fetch payment mode setting
  const paymentModeSetting = await db
    .selectFrom("platformSettings")
    .select("settingValue")
    .where("settingKey", "=", "subscription_payment_mode")
    .executeTakeFirst();
    
  const paymentMode = paymentModeSetting?.settingValue || "normal";
  console.log(`[subscriptionRenew] Operating in ${paymentMode} mode`);

  if (paymentMode === "recurring") {
    // =========================================================================
    // Phase 0: Settle renewal charges still pending at PayU (Recurring mode only)
    // =========================================================================
    console.log("[subscriptionRenew] Phase 0: Settling pending renewal charges");
    try {
      const settled = await settlePendingRenewalCharges(now);
      console.log(`[subscriptionRenew] Settled pending charges: ${JSON.stringify(settled)}`);
    } catch (err) {
      console.error("[subscriptionRenew] Failed during Phase 0:", err);
    }

    // A notice whose debit day passed without a charge (a missed run or a
    // failed charge) is void; clearing it lets Phase 1 send a fresh one.
    try {
      const cleared = await db
        .updateTable("teacherSubscriptions")
        .set({ preDebitSentAt: null })
        .where("status", "=", "active")
        .where("preDebitSentAt", "<", noticeVoid)
        .where((eb) =>
          eb.not(
            eb.exists(
              eb
                .selectFrom("subscriptionTransactions")
                .select("subscriptionTransactions.id")
                .whereRef("subscriptionTransactions.subscriptionId", "=", "teacherSubscriptions.id")
                .where("subscriptionTransactions.status", "=", "pending")
                .where("subscriptionTransactions.paymentMethod", "=", "payu_recurring")
            )
          )
        )
        .executeTakeFirst();
      if (cleared.numUpdatedRows > 0n) {
        console.log(`[subscriptionRenew] Cleared ${cleared.numUpdatedRows} stale pre-debit notices`);
      }
    } catch (err) {
      console.error("[subscriptionRenew] Failed clearing stale pre-debit notices:", err);
    }

    // =========================================================================
    // Phase 1: Send pre-debit notifications (Recurring mode only)
    // =========================================================================
    console.log("[subscriptionRenew] Phase 1: Sending pre-debit notifications");

    try {
      const subscriptionsForPreDebit = await db
        .selectFrom("teacherSubscriptions")
        .innerJoin("subscriptionPlans", "subscriptionPlans.id", "teacherSubscriptions.planId")
        .select([
          "teacherSubscriptions.id",
          "teacherSubscriptions.mandateId",
          "teacherSubscriptions.mandateStatus",
          "teacherSubscriptions.mandatePaymentMode",
          "teacherSubscriptions.promoDuration",
          "teacherSubscriptions.promoDiscountAmount",
          "teacherSubscriptions.mandateFrequency",
          "teacherSubscriptions.mandateStartDate",
          "teacherSubscriptions.lastChargeDate",
          "teacherSubscriptions.endDate",
          "subscriptionPlans.price",
        ])
        .where("teacherSubscriptions.status", "=", "active")
        .where("teacherSubscriptions.autoRenew", "=", true)
        .where("teacherSubscriptions.mandateStatus", "in", ["active", "paused"])
        .where("teacherSubscriptions.mandateId", "is not", null)
        .where("teacherSubscriptions.nextChargeDate", "is not", null)
        .where("teacherSubscriptions.nextChargeDate", "<", preDebitCutoff)
        .where("teacherSubscriptions.preDebitSentAt", "is", null)
        .where((eb) =>
          eb.not(
            eb.exists(
              eb
                .selectFrom("subscriptionTransactions")
                .select("subscriptionTransactions.id")
                .whereRef("subscriptionTransactions.subscriptionId", "=", "teacherSubscriptions.id")
                .where("subscriptionTransactions.status", "=", "pending")
                .where("subscriptionTransactions.paymentMethod", "=", "payu_recurring")
            )
          )
        )
        .execute();

      console.log(
        `[subscriptionRenew] Found ${subscriptionsForPreDebit.length} subscriptions for pre-debit`
      );

      for (const sub of subscriptionsForPreDebit) {
        if (!sub.mandateId) continue;

        try {
          // A mandate the payer revoked or paused at PayU gets no notice and no charge.
          const canRenew = await refreshMandateBeforeRenewal({
            id: sub.id,
            mandateId: sub.mandateId,
            mandateStatus: sub.mandateStatus,
            mandatePaymentMode: sub.mandatePaymentMode,
          });
          if (!canRenew) continue;

          const sentAt = new Date();
          const debitDate = noticeDebitDate(sentAt);
          const month = await mandateDebitMonth(db, sub);
          if (month && debitDate < month.openDay) {
            await holdForMandateMonth(sub, month);
            continue;
          }

          const result = await sendPreDebitNotification({
            authPayuId: sub.mandateId,
            amount: String(effectiveRenewalAmount(sub)),
            debitDate,
          });

          if (result.success) {
            await db
              .updateTable("teacherSubscriptions")
              .set({ preDebitSentAt: sentAt })
              .where("id", "=", sub.id)
              .execute();
            preDebitsSent++;
          } else {
            console.error(
              `[subscriptionRenew] Pre-debit failed for sub ${sub.id}: ${result.message}`
            );
          }
        } catch (err) {
          console.error(
            `[subscriptionRenew] Exception during pre-debit for sub ${sub.id}:`,
            err
          );
        }
      }
    } catch (err) {
      console.error("[subscriptionRenew] Failed during Phase 1:", err);
    }

    // =========================================================================
    // Phase 2: Execute charges (Recurring mode only)
    // =========================================================================
    console.log("[subscriptionRenew] Phase 2: Executing charges");

    try {
      const subscriptionsToCharge = await db
        .selectFrom("teacherSubscriptions")
        .innerJoin("subscriptionPlans", "subscriptionPlans.id", "teacherSubscriptions.planId")
        .innerJoin("teachers", "teachers.id", "teacherSubscriptions.teacherId")
        .select([
          "teacherSubscriptions.id",
          "teacherSubscriptions.mandateId",
          "teacherSubscriptions.teacherId",
          "teacherSubscriptions.planId",
          "teacherSubscriptions.endDate",
          "teacherSubscriptions.preDebitSentAt",
          "teacherSubscriptions.promoDuration",
          "teacherSubscriptions.promoDiscountAmount",
          "teacherSubscriptions.mandateFrequency",
          "teacherSubscriptions.mandateStartDate",
          "teacherSubscriptions.lastChargeDate",
          "subscriptionPlans.name as planName",
          "subscriptionPlans.price",
          "subscriptionPlans.durationDays",
          "teachers.email",
          "teachers.displayName",
          "teachers.mobileNumber",
        ])
        .where("teacherSubscriptions.status", "=", "active")
        .where("teacherSubscriptions.autoRenew", "=", true)
        .where("teacherSubscriptions.mandateStatus", "=", "active")
        .where("teacherSubscriptions.mandateId", "is not", null)
        .where("teacherSubscriptions.nextChargeDate", "is not", null)
        .where("teacherSubscriptions.nextChargeDate", "<", chargeDueCutoff)
        .where("teacherSubscriptions.preDebitSentAt", "<", noticeMatured)
        // A charge still pending at PayU may yet capture; charging again would
        // bill the teacher twice. verify-pending settles it.
        .where((eb) =>
          eb.not(
            eb.exists(
              eb
                .selectFrom("subscriptionTransactions")
                .select("subscriptionTransactions.id")
                .whereRef("subscriptionTransactions.subscriptionId", "=", "teacherSubscriptions.id")
                .where("subscriptionTransactions.status", "=", "pending")
                .where("subscriptionTransactions.paymentMethod", "=", "payu_recurring")
            )
          )
        )
        .execute();

      console.log(
        `[subscriptionRenew] Found ${subscriptionsToCharge.length} subscriptions to charge`
      );

      for (const sub of subscriptionsToCharge) {
        if (!sub.mandateId || !sub.email) continue;
        const noticeRefusal = noticeChargeRefusal(sub.preDebitSentAt, new Date());
        if (noticeRefusal) {
          console.warn(`[subscriptionRenew] Skipping charge for sub ${sub.id}: ${noticeRefusal}`);
          continue;
        }
        // A notice sent before this rule existed can name a day in a used mandate month.
        const month = await mandateDebitMonth(db, sub);
        if (month && istDay(now) < month.openDay) {
          await holdForMandateMonth(sub, month, {
            earliestDay: addDaysToDay(istDay(now), NOTICE_LEAD_DAYS + 1),
            clearNotice: true,
          });
          continue;
        }

        chargesAttempted++;
        const txnid = newChargeTxnid();
        let transactionId: number | undefined;

        try {
          const chargeAmount = effectiveRenewalAmount(sub);
          const inherited = await inheritedSubscriptionClient(db, sub.teacherId, sub.id);

          // Create pending transaction record
          const insertedTx = await db
            .insertInto("subscriptionTransactions")
            .values({
              amount: String(chargeAmount),
              teacherId: sub.teacherId,
              planId: sub.planId,
              subscriptionId: sub.id,
              status: "pending",
              paymentMethod: "payu_recurring",
              transactionId: txnid,
              ...inherited,
            })
            .returning("id")
            .executeTakeFirst();

          if (!insertedTx) continue;
          transactionId = insertedTx.id;

          const amountStr = chargeAmount.toFixed(2);

          // Execute payment intent
          const result = await executeSITransaction({
            authPayuId: sub.mandateId,
            txnid,
            amount: amountStr,
            email: sub.email,
            phone: sub.mobileNumber || "0000000000",
            firstname: sub.displayName || "User",
          });

          if (result.status === "captured") {
            chargesSucceeded++;

            const newEndDate = renewedEndDate(sub.endDate, sub.durationDays, now);

            // Update records within transaction scope
            await db.transaction().execute(async (trx) => {
              await trx
                .updateTable("teacherSubscriptions")
                .set({
                  endDate: newEndDate,
                  lastChargeDate: now,
                  nextChargeDate: newEndDate,
                  preDebitSentAt: null, // Reset for next cycle
                })
                .where("id", "=", sub.id)
                .execute();

              await trx
                .updateTable("subscriptionTransactions")
                .set({ status: "completed" })
                .where("id", "=", transactionId!)
                .execute();

              await trx
                .updateTable("teachers")
                .set({ isVerified: true })
                .where("id", "=", sub.teacherId)
                .execute();
            });

            // Dispatch confirmation email
            if (transactionId !== undefined) await sendSubscriptionTransactionNotification(transactionId);
            const template = subscriptionRenewed(
              sub.displayName,
              sub.planName,
              chargeAmount,
              newEndDate
            );
            await sendEmail({
              to: sub.email,
              subject: template.subject,
              html: template.html,
              text: template.text,
            });

          } else if (result.status === "pending") {
            chargesPending++;
            console.log(`[subscriptionRenew] Transaction pending for sub ${sub.id}`);
            // Any retry after this charge resolves needs a fresh pre-debit notice.
            await db
              .updateTable("teacherSubscriptions")
              .set({ preDebitSentAt: null })
              .where("id", "=", sub.id)
              .execute();
          } else {
            // Handing payment failure scenarios
            chargesFailed++;

            await db
              .updateTable("subscriptionTransactions")
              .set({
                status: "failed",
                notes: result.message || "Payment failed",
                ...extractPayUFailure({ status: "failure", error_Message: result.message }),
              })
              .where("id", "=", transactionId)
              .execute();

            // Dispatch failure email
            const template = subscriptionPaymentFailed(
              sub.displayName,
              sub.planName,
              Number(sub.price)
            );
            await sendEmail({
              to: sub.email,
              subject: template.subject,
              html: template.html,
              text: template.text,
            });

            // No count-based cutoff here: a failed charge just leaves the
            // subscription active and overdue, and Phase 1/2 will keep
            // sending fresh notices and retrying it on the normal cycle.
            // Phase 3 below is what actually ends the plan, once it's been
            // overdue for more than GRACE_PERIOD_DAYS - that's a single rule
            // shared with every other way a plan can lapse, rather than a
            // separate "3 strikes" path living here.
          }
        } catch (err) {
          console.error(
            `[subscriptionRenew] Exception during charge for sub ${sub.id}:`,
            err
          );
        }
      }
    } catch (err) {
      console.error("[subscriptionRenew] Failed during Phase 2:", err);
    }
  } else if (paymentMode === "normal") {
    // =========================================================================
    // Phase: Wallet Auto-Renewal (Normal mode only)
    // =========================================================================
    console.log("[subscriptionRenew] Phase: Wallet Auto-Renewal");
    try {
      const subscriptionsForWalletRenewal = await db
        .selectFrom("teacherSubscriptions")
        .innerJoin("subscriptionPlans", "subscriptionPlans.id", "teacherSubscriptions.planId")
        .innerJoin("teachers", "teachers.id", "teacherSubscriptions.teacherId")
        .select([
          "teacherSubscriptions.id",
          "teacherSubscriptions.teacherId",
          "teacherSubscriptions.planId",
          "teacherSubscriptions.endDate",
          "teacherSubscriptions.promoDuration",
          "teacherSubscriptions.promoDiscountAmount",
          "subscriptionPlans.name as planName",
          "subscriptionPlans.price",
          "subscriptionPlans.durationDays",
          "teachers.email",
          "teachers.displayName",
        ])
        .where("teacherSubscriptions.status", "=", "active")
        .where("teacherSubscriptions.autoRenew", "=", true)
        .where("subscriptionPlans.price", ">", "0")
        .where("teacherSubscriptions.endDate", "is not", null)
        .where("teacherSubscriptions.endDate", "<=", next24Hours)
        .execute();

      console.log(`[subscriptionRenew] Found ${subscriptionsForWalletRenewal.length} subscriptions for wallet renewal`);

      for (const sub of subscriptionsForWalletRenewal) {
        if (!sub.email) continue;
        chargesAttempted++;
        
        try {
          const balance = await getTeacherAvailableBalance(sub.teacherId);
          const price = effectiveRenewalAmount(sub);
          
          if (balance.availableBalance >= price) {
            const currentEndDate = sub.endDate ? new Date(sub.endDate) : now;
            const newEndDate = addDays(currentEndDate, sub.durationDays);
            const txnid = `testkart-wallet-${nanoid(10)}`;
            
            await db.transaction().execute(async (trx) => {
              await lockWallet(trx, sub.teacherId);
              const lockedBalance = await getTeacherAvailableBalance(sub.teacherId, trx);
              if (lockedBalance.availableBalance < price) {
                throw new Error(
                  `Wallet balance (${lockedBalance.availableBalance}) no longer covers renewal price ${price}`
                );
              }
              const inherited = await inheritedSubscriptionClient(trx, sub.teacherId, sub.id);

              await trx
                .insertInto("subscriptionTransactions")
                .values({
                  amount: price,
                  teacherId: sub.teacherId,
                  planId: sub.planId,
                  subscriptionId: sub.id,
                  status: "completed",
                  paymentMethod: "wallet",
                  transactionId: txnid,
                  ...inherited,
                })
                .execute();
                
              await trx
                .updateTable("teacherSubscriptions")
                .set({
                  endDate: newEndDate,
                  lastChargeDate: now,
                  nextChargeDate: newEndDate,
                  preDebitSentAt: null, // Reset for next cycle
                })
                .where("id", "=", sub.id)
                .execute();
                
              await trx
                .updateTable("teachers")
                .set({ isVerified: true })
                .where("id", "=", sub.teacherId)
                .execute();
            });
            
            walletRenewals++;
            chargesSucceeded++;
            await sendSubscriptionTransactionNotification(txnid);
            
            const template = subscriptionRenewed(
              sub.displayName,
              sub.planName,
              price,
              newEndDate
            );
            await sendEmail({
              to: sub.email,
              subject: template.subject,
              html: template.html,
              text: template.text,
            });
            console.log(`[subscriptionRenew] Successfully renewed sub ${sub.id} via wallet.`);
          } else {
            console.log(`[subscriptionRenew] Wallet balance (${balance.availableBalance}) insufficient for sub ${sub.id} (Price: ${price}). Skipping.`);
            chargesFailed++;
          }
        } catch (err) {
          console.error(`[subscriptionRenew] Exception during wallet renewal for sub ${sub.id}:`, err);
        }
      }
    } catch (err) {
      console.error("[subscriptionRenew] Failed during Wallet Auto-Renewal phase:", err);
    }
  }

  // =========================================================================
  // Phase 3: Expire overdue subscriptions (Both modes)
  // =========================================================================
  console.log("[subscriptionRenew] Phase 3: Expiring overdue subscriptions");

  try {
    let query = db
      .selectFrom("teacherSubscriptions")
      .innerJoin("subscriptionPlans", "subscriptionPlans.id", "teacherSubscriptions.planId")
      .innerJoin("teachers", "teachers.id", "teacherSubscriptions.teacherId")
      .select([
        "teacherSubscriptions.id",
        "teacherSubscriptions.teacherId",
        "teacherSubscriptions.endDate",
        "subscriptionPlans.name as planName",
        "teachers.email",
        "teachers.displayName",
      ])
      .where("teacherSubscriptions.status", "=", "active")
      .where("teacherSubscriptions.endDate", "is not", null)
      .where("teacherSubscriptions.endDate", "<", now);
      
    if (paymentMode === "recurring") {
      // A subscription still actively retrying (autoRenew on, mandate live)
      // gets a grace period instead of expiring the moment it's overdue -
      // Phase 1/2 above keep sending fresh notices and attempting the charge
      // on the normal cycle. Once it's been overdue longer than
      // RENEWAL_GRACE_PERIOD_DAYS, this catches it the same as every other
      // way a plan can lapse (autopay off, mandate paused/cancelled).
      query = query.where((eb) => eb.or([
        eb("teacherSubscriptions.autoRenew", "=", false),
        eb("teacherSubscriptions.mandateStatus", "!=", "active"),
        eb("teacherSubscriptions.mandateId", "is", null),
        // A retry held for the mandate's next month (Phase 1) keeps the plan until that day.
        eb.and([
          eb("teacherSubscriptions.endDate", "<", renewalGraceCutoff),
          eb.or([
            eb("teacherSubscriptions.nextChargeDate", "is", null),
            eb("teacherSubscriptions.nextChargeDate", "<", now),
          ]),
        ]),
      ]));
    }

    const overdueSubscriptions = await query.execute();

    console.log(
      `[subscriptionRenew] Found ${overdueSubscriptions.length} overdue subscriptions`
    );

    const freePlan = await db.selectFrom("subscriptionPlans").where("price", "=", "0").selectAll().executeTakeFirst();

    for (const sub of overdueSubscriptions) {
      if (!sub.email) continue;
      try {
        await db.transaction().execute(async (trx) => {
          await trx
            .updateTable("teacherSubscriptions")
            .set({
              status: "expired",
              autoRenew: false,
              updatedAt: now,
            })
            .where("id", "=", sub.id)
            .execute();

          if (freePlan) {
            await trx
              .insertInto("teacherSubscriptions")
              .values({
                teacherId: sub.teacherId,
                planId: freePlan.id,
                status: "active",
                startDate: now,
                endDate: new Date(now.getTime() + (freePlan.durationDays ?? 36500) * 24 * 60 * 60 * 1000),
                autoRenew: false,
                paymentMethod: "free",
                createdAt: now,
                updatedAt: now,
              })
              .execute();
          }

          await trx
            .updateTable("teachers")
            .set({ isVerified: false, updatedAt: now })
            .where("id", "=", sub.teacherId)
            .execute();
        });

        subsExpired++;

        const template = subscriptionCancelled(
          sub.displayName,
          sub.planName,
          sub.endDate ? new Date(sub.endDate) : now
        );
        await sendEmail({
          to: sub.email,
          subject: template.subject,
          html: template.html,
          text: template.text,
        });

        console.log(`[subscriptionRenew] Auto-expired overdue sub ${sub.id} for teacher ${sub.teacherId}. Moved to Free Plan.`);
      } catch (err) {
        console.error(`[subscriptionRenew] Exception expiring sub ${sub.id}:`, err);
      }
    }
  } catch (err) {
    console.error("[subscriptionRenew] Failed during Phase 3:", err);
  }

  // =========================================================================
  // Phase 3b: Revoke mandates left on closed or non-renewing plans (Both modes)
  // =========================================================================
  // Covers plans cancelled, switched or expired above or elsewhere, and
  // revokes PayU did not confirm earlier.
  let mandatesRevoked = 0;
  try {
    mandatesRevoked = await revokeLeftoverMandates();
  } catch (err) {
    console.error("[subscriptionRenew] Failed during Phase 3b:", err);
  }

  // Phase 3c: pick up mandates the payer revoked or paused in their UPI or bank app.
  try {
    const checked = await syncLiveMandates();
    console.log(`[subscriptionRenew] Phase 3c: checked ${checked} live mandates at PayU`);
  } catch (err) {
    console.error("[subscriptionRenew] Failed during Phase 3c:", err);
  }

  // =========================================================================
  // Phase 4: Send expiry reminders (Normal mode only)
  // =========================================================================
  if (paymentMode === "normal") {
    console.log("[subscriptionRenew] Phase 4: Sending expiry reminders");
    try {
      const expiringSoon = await db
        .selectFrom("teacherSubscriptions")
        .innerJoin("subscriptionPlans", "subscriptionPlans.id", "teacherSubscriptions.planId")
        .innerJoin("teachers", "teachers.id", "teacherSubscriptions.teacherId")
        .select([
          "teacherSubscriptions.id",
          "teacherSubscriptions.teacherId",
          "teacherSubscriptions.endDate",
          "subscriptionPlans.name as planName",
          "subscriptionPlans.price",
          "teachers.email",
          "teachers.displayName",
        ])
        .where("teacherSubscriptions.status", "=", "active")
        .where("subscriptionPlans.price", ">", "0")
        .where("teacherSubscriptions.endDate", "is not", null)
        .where("teacherSubscriptions.endDate", "<=", next72Hours)
        .where("teacherSubscriptions.endDate", ">", now)
        .where("teacherSubscriptions.preDebitSentAt", "is", null)
        .execute();
        
      console.log(`[subscriptionRenew] Found ${expiringSoon.length} subscriptions for expiry reminder`);

      for (const sub of expiringSoon) {
        if (!sub.email || !sub.endDate) continue;
        
        try {
          const balance = await getTeacherAvailableBalance(sub.teacherId);
          const price = Number(sub.price);
          const canCover = balance.availableBalance >= price;
          
          const subject = `Your ${sub.planName} subscription is expiring soon`;
          const html = getBrandedEmailHtml({
            title: subject,
            audience: "teacher",
            campaign: "teacher_subscription_expiring",
            preheaderText: canCover
              ? "Your wallet covers the renewal."
              : "Top up your wallet to keep the plan running.",
            eyebrow: "Subscription",
            tone: canCover ? "sage" : "peach",
            heading: "Your subscription expires soon",
            bodyHtml: `
              <p style="margin:0 0 12px;">Hi ${escapeEmailHtml(sub.displayName)},</p>
              <p style="margin:0;">Your <strong>${escapeEmailHtml(sub.planName)}</strong> plan expires on <strong>${formatEmailDate(sub.endDate)}</strong>.</p>
              <p style="margin:12px 0 0;">${
                canCover
                  ? "Your wallet balance covers the renewal, so it will go through on its own."
                  : "Your wallet balance does not cover the renewal. Top it up or renew manually to keep the plan running."
              }</p>
            `,
            table: [
              { label: "Renewal cost", value: formatEmailRupees(price), emphasize: true },
              { label: "Wallet balance", value: formatEmailRupees(balance.availableBalance) },
            ],
            ctaLabel: "Manage my subscription",
            ctaUrl: "https://testkart.in/teacher/subscription",
          });

          await sendEmail({
            to: sub.email,
            subject,
            html,
            text: `Your ${sub.planName} subscription expires on ${formatEmailDate(sub.endDate)}. Renewal cost: ${formatEmailRupees(price)}. Wallet balance: ${formatEmailRupees(balance.availableBalance)}.`,
          });
          
          await db
            .updateTable("teacherSubscriptions")
            .set({ preDebitSentAt: new Date() })
            .where("id", "=", sub.id)
            .execute();
            
          remindersSent++;
        } catch (err) {
          console.error(`[subscriptionRenew] Exception sending reminder for sub ${sub.id}:`, err);
        }
      }
    } catch (err) {
      console.error("[subscriptionRenew] Failed during Phase 4:", err);
    }
  }

  console.log(`[subscriptionRenew] Summary:`);
  console.log(`  Mode: ${paymentMode}`);
  if (paymentMode === "recurring") {
    console.log(`  Pre-debits sent: ${preDebitsSent}`);
  }
  if (paymentMode === "normal") {
    console.log(`  Wallet renewals: ${walletRenewals}`);
    console.log(`  Reminders sent: ${remindersSent}`);
  }
  console.log(`  Charges attempted: ${chargesAttempted}`);
  console.log(`  Charges succeeded: ${chargesSucceeded}`);
  console.log(`  Charges failed: ${chargesFailed}`);
  if (paymentMode === "recurring") {
    console.log(`  Charges pending: ${chargesPending}`);
  }
  console.log(`  Subscriptions expired: ${subsExpired}`);
  console.log(`  Leftover mandates handled: ${mandatesRevoked}`);
  console.log("[subscriptionRenew] Scheduled job completed.");
}