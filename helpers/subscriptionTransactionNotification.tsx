import { db } from "./db";
import { sendEmail, type SendEmailParams } from "./sendEmail";
import { escapeEmailHtml, getBrandedEmailHtml } from "./emailBaseTemplate";

type CompletedSubscriptionPayment = {
  id: number; teacherId: number; teacherName: string; planName: string;
  paymentMethod: string | null; paymentReference: string | null;
  amount: number; walletPortion?: number; createdAt: Date | null;
};
const rupees = (amount: number) => new Intl.NumberFormat("en-IN", {style:"currency",currency:"INR"}).format(amount);
export function renderSubscriptionTransactionNotification(payment: CompletedSubscriptionPayment): SendEmailParams {
  const method = payment.paymentMethod === "payu_recurring" ? "PayU Autopay" :
    payment.paymentMethod === "payu" ? "PayU" : payment.paymentMethod === "wallet" ? "Wallet" : "Other";
  const wallet = payment.walletPortion ?? 0;
  const total = payment.amount + wallet;
  const date = payment.createdAt ? new Date(payment.createdAt).toLocaleString("en-IN", {timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"}) + " IST" : "Not recorded";
  const subject = "New Subscription Payment Completed - #" + payment.id;
  return {
    to: "transactions@testkart.in",
    subject,
    idempotencyKey: "subscription-transaction-admin-v1-" + payment.id,
    html: getBrandedEmailHtml({
      title: subject, audience:"admin", eyebrow:"Subscription payment", tone:"mint", heading:"Subscription payment completed",
      subheading: "Transaction #" + payment.id,
      table: [
        {label:"Teacher",value:escapeEmailHtml(payment.teacherName)},
        {label:"Teacher ID",value:String(payment.teacherId)},
        {label:"Plan",value:escapeEmailHtml(payment.planName)},
        {label:"Payment method",value:wallet > 0 ? method + " + Wallet" : method},
        {label:"Payment reference",value:escapeEmailHtml(payment.paymentReference ?? "Not recorded")},
        {label:"Transaction created",value:escapeEmailHtml(date)},
        ...(wallet > 0 ? [{label:"Gateway payment",value:rupees(payment.amount)},{label:"Wallet portion",value:rupees(wallet)}] : []),
        {label:"Total paid",value:rupees(total),emphasize:true},
      ],
      ctaLabel:"View subscription transactions", ctaUrl:"https://testkart.in/admin/transactions?view=subscription",
    }),
  };
}

// Call only after a newly completed transaction commits. Never interrupt a
// successful payment if email delivery fails. No invoice or billing verification required.
export async function sendSubscriptionTransactionNotification(identifier: number | string): Promise<void> {
  try {
    let query = db.selectFrom("subscriptionTransactions as txn")
      .innerJoin("teachers as teacher","teacher.id","txn.teacherId")
      .innerJoin("subscriptionPlans as plan","plan.id","txn.planId")
      .select(["txn.id","txn.teacherId","txn.planId","txn.amount","txn.paymentMethod","txn.transactionId as paymentReference","txn.createdAt","teacher.displayName as teacherName","plan.name as planName"])
      .where("txn.status","=","completed").where("txn.subscriptionId","is not",null).where("txn.refundedAt","is",null);
    query = typeof identifier === "number" ? query.where("txn.id","=",identifier) : query.where("txn.transactionId","=",identifier);
    const txn = await query.executeTakeFirst();
    if (!txn) return;
    // Mirror the recorded payment ledger; notification must not recalculate charges.
    const amount = Number(txn.amount);
    if (!Number.isFinite(amount) || amount <= 0) return;
    let walletPortion = 0;
    if (txn.paymentMethod === "payu" && txn.paymentReference) {
      const wallet = await db.selectFrom("subscriptionTransactions")
        .select(eb => eb.fn.sum("amount").as("total"))
        .where("teacherId","=",txn.teacherId).where("planId","=",txn.planId)
        .where("paymentMethod","=","wallet").where("status","=","completed").where("refundedAt","is",null)
        .where("notes","=","Partial wallet payment mapped to PayU Txn: " + txn.paymentReference)
        .executeTakeFirst();
      walletPortion = Number(wallet?.total ?? 0);
    }
    const result = await sendEmail(renderSubscriptionTransactionNotification({
      ...txn, amount, walletPortion, teacherName: txn.teacherName || "Teacher",
    }));
    if (!result.success) console.error("[subscriptionTransactionNotification] Send failed for transaction", txn.id, result.error);
  } catch (error) {
    console.error("[subscriptionTransactionNotification] Failed for", identifier, error);
  }
}