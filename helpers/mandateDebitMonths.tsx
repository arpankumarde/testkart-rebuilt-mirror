import { Kysely, Transaction } from "kysely";
import { DB } from "./schema";
import { addDaysToDay, istDay } from "./renewalNoticeSchedule";
import { CHARGE_TXNID_PATTERNS } from "./teacherMandate";

/**
 * A monthly UPI mandate allows one debit per month, counted from the day it was
 * set up; a second debit in the same month is refused ("Execution already sent
 * for the mandate sequence", E9256), and so is a second notice. Plans renew
 * every 30 days, so a renewal can land in a month whose debit is already used,
 * e.g. 30 days after a 22 October sign-up is still October's month.
 *
 * A month is used by a successful charge (lastChargeDate, the sign-up included)
 * or by a failed charge that reached the bank (PayU status "failed", e.g.
 * insufficient funds). One PayU refused itself ("bounced", E92xx) uses nothing.
 *
 * The next month opens one day after its calendar boundary, so a debit at
 * 06:00 IST never falls before the hour the mandate was set up.
 */
const BOUNDARY_BUFFER_DAYS = 1;

/** yyyy-mm-dd plus whole months, clamped to the month's last day. */
export function addMonthsToDay(day: string, months: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, lastDay));
  return first.toISOString().slice(0, 10);
}

/** The first IST day a debit may run after one on lastDebitDay, for a mandate set up on startDay. */
export function nextOpenDebitDay(startDay: string, lastDebitDay: string): string {
  let month = 0;
  while (addMonthsToDay(startDay, month + 1) <= lastDebitDay) month++;
  return addDaysToDay(addMonthsToDay(startDay, month + 1), BOUNDARY_BUFFER_DAYS);
}

export type MandateDebitMonth = {
  /** First IST day (yyyy-mm-dd) the next debit can run. */
  openDay: string;
  /** The current month was used by a failed debit, not a payment. */
  usedByFailure: boolean;
};

export type MandateMonthSubscription = {
  id: number;
  mandateFrequency: string | null;
  mandateStartDate: Date | string | null;
  lastChargeDate: Date | string | null;
};

/** When this subscription's mandate next allows a debit, or null when the rule does not apply. */
export async function mandateDebitMonth(
  executor: Kysely<DB> | Transaction<DB>,
  sub: MandateMonthSubscription
): Promise<MandateDebitMonth | null> {
  if ((sub.mandateFrequency ?? "").toUpperCase() !== "MONTHLY" || !sub.mandateStartDate) return null;

  const bankFailure = await executor
    .selectFrom("subscriptionTransactions")
    .select("transactionDate")
    .where("subscriptionId", "=", sub.id)
    .where("status", "=", "failed")
    .where("paymentGatewayStatus", "=", "failed")
    .where((eb) => eb.or(CHARGE_TXNID_PATTERNS.map((pattern) => eb("transactionId", "like", pattern))))
    .orderBy("transactionDate", "desc")
    .limit(1)
    .executeTakeFirst();

  const lastPaid = new Date(sub.lastChargeDate ?? sub.mandateStartDate);
  const failedAt = bankFailure?.transactionDate ? new Date(bankFailure.transactionDate) : null;
  const usedByFailure = !!failedAt && failedAt > lastPaid;
  const lastDebit = usedByFailure && failedAt ? failedAt : lastPaid;

  return {
    openDay: nextOpenDebitDay(istDay(sub.mandateStartDate), istDay(lastDebit)),
    usedByFailure,
  };
}

/** Why a debit on debitDay would be refused for falling in a used mandate month, or null. */
export function debitMonthRefusal(month: MandateDebitMonth | null, debitDay: string): string | null {
  if (!month || debitDay >= month.openDay) return null;
  const opens = new Date(`${month.openDay}T00:00:00+05:30`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  return `This month's autopay debit is already used${
    month.usedByFailure ? " by a failed attempt" : ""
  }. The next one can run from ${opens}.`;
}
