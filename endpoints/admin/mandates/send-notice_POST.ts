import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { schema, OutputType } from "./send-notice_POST.schema";
import superjson from "superjson";
import { sendPreDebitNotification } from "../../../helpers/payuSIApi";
import { effectiveRenewalAmount } from "../../../helpers/subscriptionPromoCodes";
import { noticeDebitDate, noticeLeadRefusal } from "../../../helpers/renewalNoticeSchedule";
import { refreshMandateBeforeRenewal } from "../../../helpers/teacherMandate";

/**
 * Admin-triggered equivalent of subscriptionRenew's Phase 1 (send pre-debit
 * notice), for a single subscription. The scheduled job only sends a notice
 * once a subscription's nextChargeDate is close; this lets an admin send one
 * right now for a subscription that is stuck (e.g. a failed charge cleared
 * the old notice and the teacher doesn't want to wait for tomorrow's run).
 *
 * This does NOT charge anything - PayU still requires the notice to sit for
 * at least 48 hours before a debit on it will succeed (helpers/
 * renewalNoticeSchedule). Use admin/mandates/retry-charge once that window
 * has passed.
 */
export async function handle(request: Request) {
  try {
    await getAdminServerSessionOrThrow(request);
    const { subscriptionId } = schema.parse(superjson.parse(await request.text()));

    const subscription = await db
      .selectFrom("teacherSubscriptions")
      .innerJoin("subscriptionPlans", "teacherSubscriptions.planId", "subscriptionPlans.id")
      .where("teacherSubscriptions.id", "=", subscriptionId)
      .select([
        "teacherSubscriptions.id",
        "teacherSubscriptions.status",
        "teacherSubscriptions.mandateId",
        "teacherSubscriptions.mandateStatus",
        "teacherSubscriptions.mandatePaymentMode",
        "teacherSubscriptions.preDebitSentAt",
        "teacherSubscriptions.promoDuration",
        "teacherSubscriptions.promoDiscountAmount",
        "subscriptionPlans.price",
      ])
      .executeTakeFirst();

    if (!subscription) {
      throw new Error("Subscription not found.");
    }
    if (!subscription.mandateId) {
      throw new Error("This subscription has no mandate.");
    }
    if (subscription.status !== "active") {
      throw new Error("The subscription itself is not active.");
    }
    // A notice already sent and still within its 48h-to-void window doesn't need another.
    if (!noticeLeadRefusal(subscription.preDebitSentAt, new Date())) {
      throw new Error(
        "A usable pre-debit notice already exists for this mandate. Use \"Charge now\" instead."
      );
    }

    const canRenew = await refreshMandateBeforeRenewal({
      id: subscription.id,
      mandateId: subscription.mandateId,
      mandateStatus: subscription.mandateStatus,
      mandatePaymentMode: subscription.mandatePaymentMode,
    });
    if (!canRenew) {
      throw new Error("The mandate is no longer active at PayU; it cannot be charged.");
    }

    const sentAt = new Date();
    const debitDate = noticeDebitDate(sentAt);
    const chargeAmount = effectiveRenewalAmount(subscription);

    const result = await sendPreDebitNotification({
      authPayuId: subscription.mandateId,
      amount: String(chargeAmount),
      debitDate,
    });

    if (!result.success) {
      throw new Error(result.message || "PayU rejected the pre-debit notice.");
    }

    await db
      .updateTable("teacherSubscriptions")
      .set({ preDebitSentAt: sentAt })
      .where("id", "=", subscription.id)
      .execute();

    return new Response(
      superjson.stringify({
        success: true,
        message: `Notice sent. PayU will allow the charge on ${debitDate} (use "Charge now" once that date arrives, or wait for the automatic run).`,
        debitDate,
      } satisfies OutputType)
    );
  } catch (error) {
    console.error("[admin/mandates/send-notice] Failed:", error);
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Failed to send pre-debit notice." }),
      { status: 400 }
    );
  }
}
