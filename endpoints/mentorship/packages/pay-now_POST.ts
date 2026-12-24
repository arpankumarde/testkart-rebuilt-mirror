import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { isStudentAccount, STUDENT_ACCOUNT_REQUIRED } from "../../../helpers/studentAccountRequired";
import { cashfreeGatewayEnv, fetchCashfreeOrder, getCashfreeConfig, terminateCashfreeOrder } from "../../../helpers/cashfree";
import { openCashfreeSession, settleCashfreeOrder } from "../../../helpers/cashfreeOrders";
import {
  cancelCashfreeSubscriptionPayment,
  FAILED_SUBSCRIPTION_PAYMENT_STATUSES,
  fetchCashfreeSubscriptionPayment,
} from "../../../helpers/cashfreeSubscriptions";
import { CHECKOUT_HOLD_MINUTES } from "../../../helpers/liveLessonConfig";
import {
  completeLiveCycle,
  getLiveBalance,
  isPayuRenewalRef,
  PAY_NOW_METHODS,
  payNowOrderRef,
  payNowRefPrefix,
  payuPayNowRefPrefix,
  roundMoney,
  settleLiveRenewal,
  studentBalanceLock,
} from "../../../helpers/livePackages";
import { sendRenewalPaidEmail } from "../../../helpers/livePackageEmails";
import { getOrderClientInfo } from "../../../helpers/orderClientInfo";
import { assertSoldOnStore, livePackageStoreId, liveSaleStore } from "../../../helpers/liveSaleStore";
import { assertPayuConfigured, buildPayuLiveFields, liveGatewayFor } from "../../../helpers/liveGateway";
import { verifyPayUPayment } from "../../../helpers/verifyPayUPayment";
import { schema, OutputType } from "./pay-now_POST.schema";

const fail = (error: string, status = 400) => new Response(superjson.stringify({ error }), { status });
const completed = () => new Response(superjson.stringify({ kind: "completed" } satisfies OutputType));

/**
 * One-time payment for a due renewal: autopay failed, or the package has no autopay. A failed
 * debit is cancelled at Cashfree first (a PayU debit is checked instead, as PayU cannot cancel
 * one); an unpaid earlier Cashfree "Pay now" order for the cycle is
 * reused while its checkout is open (and the live class gateway is Cashfree), otherwise
 * terminated; an earlier PayU one is cancelled, and refunded by the PayU callback if paid anyway.
 * The cycle stays "failed" until an order is paid; completeLiveCycle then makes the paying order
 * the cycle's order. The gateway follows helpers/liveGateway. The order belongs to the store the
 * package was bought on, wherever it is paid, as its renewals do.
 */
export async function handle(request: Request) {
  try {
    const store = await liveSaleStore(request);
    const { user } = await getServerUserSession(request);
    if (!isStudentAccount(user)) return fail(STUDENT_ACCOUNT_REQUIRED, 403);
    const { packageId } = schema.parse(superjson.parse(await request.text()));
    const pkg = await db.selectFrom("livePackages").select(["studentId", "teacherId", "status"]).where("id", "=", packageId).executeTakeFirst();
    if (!pkg || pkg.studentId !== user.id) return fail("Package not found.", 404);
    assertSoldOnStore(store, pkg.teacherId);
    if (pkg.status !== "past_due") return fail("Nothing is due on this package.");

    const cycle = await db
      .selectFrom("livePackageCycles")
      .select(["id", "amount", "graceUntil", "cycleNumber", "paymentId", "chargeRequestedAt"])
      .where("packageId", "=", packageId)
      .where("status", "=", "failed")
      .orderBy("cycleNumber", "desc")
      .executeTakeFirst();
    if (!cycle || !cycle.graceUntil || new Date(cycle.graceUntil) < new Date()) return fail("The time to pay for this renewal has passed.");

    if (isPayuRenewalRef(cycle.paymentId)) {
      // A PayU debit cannot be cancelled: one made is settled first, and one PayU still processes blocks a second payment.
      if (cycle.chargeRequestedAt && cycle.paymentId) {
        if ((await settleLiveRenewal(cycle.id)) === "paid") return completed();
        const debit = await verifyPayUPayment(cycle.paymentId).catch(() => null);
        if (debit?.success && debit.status !== "failure") {
          return fail("Your autopay debit is still being processed. Please check again in a few minutes.");
        }
      }
    } else if (cycle.paymentId) {
      const mandate = await db
        .selectFrom("liveMandates")
        .select("subscriptionId")
        .where("packageId", "=", packageId)
        .orderBy("createdAt", "desc")
        .executeTakeFirst();
      const debit = mandate ? await fetchCashfreeSubscriptionPayment(mandate.subscriptionId, cycle.paymentId).catch(() => null) : null;
      if (mandate && debit) {
        if (debit.payment_status === "SUCCESS") {
          if ((await settleLiveRenewal(cycle.id)) === "paid") return completed();
          return fail("Your autopay debit went through and is being confirmed. Please check again in a few minutes.");
        }
        if (!FAILED_SUBSCRIPTION_PAYMENT_STATUSES.includes(debit.payment_status)) {
          try {
            await cancelCashfreeSubscriptionPayment(mandate.subscriptionId, cycle.paymentId);
          } catch {
            return fail("Your autopay debit is still being processed. Please check again in a few minutes.");
          }
        }
      }
    }

    const gateway = await liveGatewayFor(request);
    if (gateway === "payu") assertPayuConfigured();
    const prefix = payNowRefPrefix(cycle.id);
    const payuPrefix = payuPayNowRefPrefix(cycle.id);
    const earlier = await db
      .selectFrom("orders")
      .select(["id", "paymentTransactionId", "paymentMethod"])
      .where("userId", "=", user.id)
      .where("status", "=", "pending")
      .where((eb) =>
        eb.or([
          eb.and([eb("paymentMethod", "=", "cashfree"), eb("paymentTransactionId", "like", `${prefix}%`)]),
          eb.and([eb("paymentMethod", "=", "payu"), eb("paymentTransactionId", "like", `${payuPrefix}%`)]),
        ])
      )
      .execute();
    for (const o of earlier) {
      const ref = o.paymentTransactionId as string;
      if (o.paymentMethod === "payu") {
        await db
          .updateTable("orders")
          .set({ status: "cancelled", updatedAt: new Date() })
          .where("id", "=", o.id)
          .where("status", "=", "pending")
          .execute();
        continue;
      }
      const cf = await fetchCashfreeOrder(ref).catch(() => null);
      if (gateway === "cashfree" && cf?.order_status === "ACTIVE" && cf.payment_session_id) {
        const session = { orderId: o.id, cashfreeOrderId: ref, paymentSessionId: cf.payment_session_id, mode: getCashfreeConfig().mode };
        return new Response(superjson.stringify({ kind: "checkout", session } satisfies OutputType));
      }
      if (cf?.order_status === "PAID" || !(await terminateCashfreeOrder(ref))) {
        const settled = await settleCashfreeOrder(o.id).catch(() => null);
        if (settled?.orderStatus === "completed") return completed();
        return fail("An earlier payment for this renewal is still being confirmed. Please check again in a few minutes.");
      }
      await db
        .updateTable("orders")
        .set({ status: "cancelled", updatedAt: new Date() })
        .where("id", "=", o.id)
        .where("status", "=", "pending")
        .execute();
    }

    const cashfreeOrderId = payNowOrderRef(cycle.id, gateway);
    const storeId = await livePackageStoreId(packageId);
    const prep = await db.transaction().execute(async (trx) => {
      await studentBalanceLock(user.id).execute(trx);
      const fresh = await trx.selectFrom("livePackageCycles").select("status").where("id", "=", cycle.id).forUpdate().executeTakeFirst();
      if (fresh?.status !== "failed") throw new Error(fresh?.status === "paid" ? "This renewal is already paid." : "Nothing is due on this package.");
      const open = await trx
        .selectFrom("orders")
        .select("id")
        .where("status", "=", "pending")
        .where("paymentMethod", "in", PAY_NOW_METHODS)
        .where((eb) => eb.or([eb("paymentTransactionId", "like", `${prefix}%`), eb("paymentTransactionId", "like", `${payuPrefix}%`)]))
        .executeTakeFirst();
      if (open) throw new Error("A payment for this renewal was just started. Please try again.");

      const amount = Number(cycle.amount);
      const balance = await getLiveBalance(user.id, trx);
      const balanceUsed = roundMoney(Math.max(0, Math.min(balance, amount)));
      const toPay = roundMoney(amount - balanceUsed);
      // The balance stays held while the renewal can still be paid.
      const holdUntil = new Date(Math.max(new Date(cycle.graceUntil as Date).getTime(), Date.now() + CHECKOUT_HOLD_MINUTES * 60000));
      const order = await trx
        .insertInto("orders")
        .values({
          userId: user.id,
          ...getOrderClientInfo(request),
          storeId,
          totalAmount: toPay.toFixed(2),
          status: toPay > 0 ? "pending" : "completed",
          paymentMethod: toPay > 0 ? gateway : "live_balance",
          paymentTransactionId: cashfreeOrderId,
          liveBalanceUsed: balanceUsed.toFixed(2),
          liveHoldUntil: holdUntil,
          emailsSentAt: new Date(),
          ...(toPay > 0 ? (gateway === "cashfree" ? { gatewayEnv: cashfreeGatewayEnv() } : {}) : { paidAt: new Date() }),
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      const summary = toPay > 0 ? null : await completeLiveCycle(trx, cycle.id, null, order.id);
      return { orderId: order.id, toPay, summary };
    });

    if (prep.toPay <= 0) {
      if (prep.summary) await sendRenewalPaidEmail(prep.summary);
      return completed();
    }

    if (gateway === "payu") {
      const payu = buildPayuLiveFields({ txnid: cashfreeOrderId, amount: prep.toPay, productInfo: `Live classes, cycle ${cycle.cycleNumber}`, user });
      return new Response(superjson.stringify({ kind: "payu", orderId: prep.orderId, payu } satisfies OutputType));
    }

    const session = await openCashfreeSession({
      orderId: prep.orderId,
      cashfreeOrderId,
      amount: prep.toPay,
      user,
      returnPath: "/student/live-teaching",
      note: `Live classes, cycle ${cycle.cycleNumber}`,
    });
    return new Response(superjson.stringify({ kind: "checkout", session } satisfies OutputType));
  } catch (error) {
    console.error("Package pay-now failed:", error);
    return fail(error instanceof Error ? error.message : "Could not start the payment.");
  }
}
