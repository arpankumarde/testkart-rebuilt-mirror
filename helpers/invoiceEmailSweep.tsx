import { db } from "./db";
import { sendSubscriptionInvoiceEmail } from "./sendSubscriptionInvoiceEmail";

// Email delivery only. Invoice reconciliation is admin-initiated.
const EMAIL_BATCH_SIZE = 100;

/**
 * Deliver already-issued subscription invoices. Never create or recover
 * invoices in this job. Students download their invoices from Orders.
 */
export async function invoiceEmailSweep(): Promise<void> {
  console.log("[invoiceEmailSweep] Starting scheduled job...");

  let subscriptionEmailed = 0;
  try {
    const pendingSubscriptionEmails = await db
      .selectFrom("subscriptionTransactions")
      .select(["id"])
      .where("status", "=", "completed")
      .where("invoiceNumber", "is not", null)
      .where("invoiceEmailSentAt", "is", null)
      .orderBy("createdAt", "asc")
      .limit(EMAIL_BATCH_SIZE)
      .execute();

    for (const txn of pendingSubscriptionEmails) {
      await sendSubscriptionInvoiceEmail(txn.id);
      subscriptionEmailed++;
    }
  } catch (error) {
    console.error("[invoiceEmailSweep] Failed to sweep subscription invoice emails:", error);
  }

  console.log(`[invoiceEmailSweep] Sent ${subscriptionEmailed} subscription invoice email(s)`);
  console.log("[invoiceEmailSweep] Scheduled job completed.");
}
