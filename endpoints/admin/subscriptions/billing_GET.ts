import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { effectiveRenewalAmount } from "../../../helpers/subscriptionPromoCodes";
import { CHARGE_TXNID_PATTERNS } from "../../../helpers/teacherMandate";
import { mandateDebitMonth } from "../../../helpers/mandateDebitMonths";
import { SubscriptionStatus } from "../../../helpers/schema";
import { BillingRow, OutputType } from "./billing_GET.schema";
import superjson from "superjson";
import { sql } from "kysely";

export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);

    const [subs, paymentModeSetting] = await Promise.all([
      db
        .selectFrom("teacherSubscriptions as ts")
        .innerJoin("teachers as u", "u.id", "ts.teacherId")
        .innerJoin("subscriptionPlans as sp", "sp.id", "ts.planId")
        .leftJoin("promoCodes as pc", "pc.id", "ts.promoCodeId")
        .where(sql<boolean>`sp.price > 0`)
        .select([
          "ts.id as subscriptionId",
          "ts.teacherId",
          "u.displayName as teacherName",
          "u.email as teacherEmail",
          "ts.planId",
          "sp.name as planName",
          "sp.price as planPrice",
          "sp.durationDays",
          sql<SubscriptionStatus>`ts.status::text`.as("rawStatus"),
          "ts.startDate",
          "ts.endDate",
          "ts.nextChargeDate",
          "ts.autoRenew",
          "ts.paymentMethod",
          "ts.mandateId",
          "ts.mandateStatus",
          "ts.mandateMaxAmount",
          "ts.preDebitSentAt",
          "ts.mandateFrequency",
          "ts.mandateStartDate",
          "ts.lastChargeDate",
          "ts.promoDuration",
          "ts.promoDiscountAmount",
          "pc.code as promoCode",
          "ts.platformFeeOverride",
          "ts.adminNote",
          "ts.createdAt",
        ])
        .orderBy("ts.id", "desc")
        .limit(5000)
        .execute(),
      db
        .selectFrom("platformSettings")
        .select("settingValue")
        .where("settingKey", "=", "subscription_payment_mode")
        .executeTakeFirst(),
    ]);

    /* Keep each teacher's active subscription, or their latest one when none is active. */
    const chosen = new Map<number, (typeof subs)[number]>();
    for (const s of subs) {
      const current = chosen.get(s.teacherId);
      if (!current) {
        chosen.set(s.teacherId, s);
      } else if (current.rawStatus !== "active" && s.rawStatus === "active") {
        chosen.set(s.teacherId, s);
      }
    }

    const teacherIds = [...chosen.keys()];
    const subscriptionIds = [...chosen.values()].map((s) => s.subscriptionId);

    const [paidRows, lastRows, pendingRows] = teacherIds.length
      ? await Promise.all([
          db
            .selectFrom("subscriptionTransactions")
            .where("teacherId", "in", teacherIds)
            .where("status", "=", "completed")
            .select([
              "teacherId",
              sql<string>`count(*)`.as("paidCount"),
              sql<string>`COALESCE(SUM(amount), 0)`.as("paidTotal"),
            ])
            .groupBy("teacherId")
            .execute(),
          db
            .selectFrom("subscriptionTransactions")
            .where("teacherId", "in", teacherIds)
            .distinctOn("teacherId")
            .select([
              "teacherId",
              sql<string>`status::text`.as("status"),
              "transactionDate",
              "amount",
              sql<string | null>`COALESCE(payment_error_message, payment_bank_message, notes)`.as("error"),
            ])
            .orderBy("teacherId")
            .orderBy("transactionDate", "desc")
            .orderBy("id", "desc")
            .execute(),
          db
            .selectFrom("subscriptionTransactions")
            .where("subscriptionId", "in", subscriptionIds)
            .where("status", "=", "pending")
            .where((eb) => eb.or(CHARGE_TXNID_PATTERNS.map((pattern) => eb("transactionId", "like", pattern))))
            .select("subscriptionId")
            .execute(),
        ])
      : [[], [], []];

    const liveMandates = [...chosen.values()].filter((s) => s.rawStatus === "active" && s.mandateId && s.mandateStatus === "active");
    const debitMonths = new Map(
      await Promise.all(liveMandates.map(async (s) => [s.subscriptionId, await mandateDebitMonth(db, { ...s, id: s.subscriptionId })] as const))
    );

    const paidByTeacher = new Map(paidRows.map((r) => [r.teacherId, r]));
    const lastByTeacher = new Map(lastRows.map((r) => [r.teacherId, r]));
    const pendingSubs = new Set(pendingRows.map((r) => r.subscriptionId));

    const rows: BillingRow[] = [...chosen.values()].map((s) => {
      const paid = paidByTeacher.get(s.teacherId);
      const last = lastByTeacher.get(s.teacherId);
      return {
        subscriptionId: s.subscriptionId,
        teacherId: s.teacherId,
        teacherName: s.teacherName,
        teacherEmail: s.teacherEmail,
        planId: s.planId,
        planName: s.planName,
        planPrice: Number(s.planPrice),
        durationDays: s.durationDays,
        chargeAmount: effectiveRenewalAmount({
          price: s.planPrice,
          promoDuration: s.promoDuration,
          promoDiscountAmount: s.promoDiscountAmount,
        }),
        status: s.rawStatus,
        startDate: s.startDate,
        endDate: s.endDate,
        nextChargeDate: s.nextChargeDate,
        autoRenew: !!s.autoRenew,
        paymentMethod: s.paymentMethod,
        isAdminTrial: s.paymentMethod === "admin_trial",
        hasMandate: !!s.mandateId,
        mandateStatus: s.mandateStatus,
        mandateMaxAmount: s.mandateMaxAmount !== null ? Number(s.mandateMaxAmount) : null,
        preDebitSentAt: s.preDebitSentAt,
        chargePending: pendingSubs.has(s.subscriptionId),
        nextOpenDebitDay: debitMonths.get(s.subscriptionId)?.openDay ?? null,
        monthUsedByFailure: debitMonths.get(s.subscriptionId)?.usedByFailure ?? false,
        promoDuration: s.promoDuration,
        promoDiscountAmount: s.promoDiscountAmount !== null ? Number(s.promoDiscountAmount) : null,
        promoCode: s.promoCode,
        platformFeeOverride: s.platformFeeOverride !== null ? Number(s.platformFeeOverride) : null,
        adminNote: s.adminNote,
        paidCount: paid ? Number(paid.paidCount) : 0,
        paidTotal: paid ? Number(paid.paidTotal) : 0,
        lastPayment: last
          ? {
              status: last.status,
              date: last.transactionDate,
              amount: Number(last.amount),
              error: last.status === "failed" ? last.error : null,
            }
          : null,
      };
    });

    const output: OutputType = {
      rows,
      paymentMode: paymentModeSetting?.settingValue || "normal",
    };
    return new Response(superjson.stringify(output), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[admin/subscriptions/billing] Failed:", error);
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not load subscriptions." }),
      { status: 400 }
    );
  }
}
