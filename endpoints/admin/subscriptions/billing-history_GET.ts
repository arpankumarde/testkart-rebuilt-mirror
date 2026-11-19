import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { schema, OutputType } from "./billing-history_GET.schema";
import superjson from "superjson";
import { sql } from "kysely";

export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);
    const url = new URL(request.url);
    const { teacherId } = schema.parse({ teacherId: Number(url.searchParams.get("teacherId")) });

    const [payments, periods] = await Promise.all([
      db
        .selectFrom("subscriptionTransactions as st")
        .leftJoin("subscriptionPlans as sp", "sp.id", "st.planId")
        .where("st.teacherId", "=", teacherId)
        .select([
          "st.id",
          "st.transactionDate",
          "st.amount",
          sql<string>`st.status::text`.as("status"),
          "sp.name as planName",
          "st.paymentMethod",
          "st.notes",
          "st.invoiceNumber",
          sql<string | null>`COALESCE(st.payment_error_message, st.payment_bank_message, st.notes)`.as("error"),
        ])
        .orderBy("st.transactionDate", "desc")
        .orderBy("st.id", "desc")
        .limit(500)
        .execute(),
      db
        .selectFrom("teacherSubscriptions as ts")
        .innerJoin("subscriptionPlans as sp", "sp.id", "ts.planId")
        .where("ts.teacherId", "=", teacherId)
        .where((eb) => eb.or([eb("sp.price", ">", "0"), eb("ts.paymentMethod", "=", "admin_trial")]))
        .select([
          "ts.id as subscriptionId",
          "sp.name as planName",
          "sp.price as planPrice",
          sql<string>`CASE WHEN ts.status = 'active' AND ts.end_date IS NOT NULL AND ts.end_date < NOW() THEN 'expired' ELSE ts.status::text END`.as(
            "status"
          ),
          "ts.paymentMethod",
          "ts.startDate",
          "ts.endDate",
        ])
        .orderBy("ts.id", "desc")
        .execute(),
    ]);

    const output: OutputType = {
      payments: payments.map((p) => ({
        id: p.id,
        date: p.transactionDate,
        amount: Number(p.amount),
        status: p.status,
        planName: p.planName ?? "Plan",
        method: p.paymentMethod,
        byAdmin: (p.notes ?? "").startsWith("Admin-triggered"),
        invoiceNumber: p.invoiceNumber,
        error: p.status === "failed" ? p.error : null,
      })),
      periods: periods.map((p) => ({
        subscriptionId: p.subscriptionId,
        planName: p.planName,
        planPrice: Number(p.planPrice),
        status: p.status,
        paymentMethod: p.paymentMethod,
        startDate: p.startDate,
        endDate: p.endDate,
      })),
    };
    return new Response(superjson.stringify(output), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[admin/subscriptions/billing-history] Failed:", error);
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not load the payment history." }),
      { status: 400 }
    );
  }
}
