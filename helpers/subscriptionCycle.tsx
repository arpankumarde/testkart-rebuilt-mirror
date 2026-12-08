/*
 * Billing periods for teacher plans. New plans are sold quarterly or yearly;
 * monthly plans are no longer offered but keep renewing for teachers whose
 * monthly autopay is still on, until they switch it off.
 */

export type PlanBillingCycle = "monthly" | "quarterly" | "yearly" | "none";

export const SELLABLE_CYCLES = ["quarterly", "yearly"] as const;
export type SellableCycle = (typeof SELLABLE_CYCLES)[number];

/** A plan's period, from its billing_cycle, falling back to its length for older rows. */
export function planBillingCycle(plan: { billingCycle: string; durationDays: number }): PlanBillingCycle {
  if (plan.billingCycle === "none") return "none";
  if (plan.billingCycle === "quarterly" || plan.billingCycle === "yearly") return plan.billingCycle;
  if (plan.durationDays >= 360) return "yearly";
  if (plan.durationDays >= 85) return "quarterly";
  return "monthly";
}

export const CYCLE_UNIT: Record<Exclude<PlanBillingCycle, "none">, string> = {
  monthly: "month",
  quarterly: "quarter",
  yearly: "year",
};

export const CYCLE_MONTHS: Record<Exclude<PlanBillingCycle, "none">, number> = {
  monthly: 1,
  quarterly: 3,
  yearly: 12,
};

/*
 * How the PayU autopay mandate is registered for each period. Quarterly and
 * yearly use ADHOC (debits whenever presented, up to the mandate amount, each
 * announced by a pre-debit notice), as live class orders already do. A fixed
 * quarterly or yearly mandate would refuse the full charge 30 days after a
 * first-month debit, since both fall in the same period. `frequency` is the
 * label stored on the subscription; only MONTHLY mandates keep the
 * one-debit-a-month rule (helpers/mandateDebitMonths).
 */
export function mandateSchedule(cycle: PlanBillingCycle): { billingCycle: "MONTHLY" | "YEARLY" | "ADHOC"; billingInterval: 1; frequency: string } {
  if (cycle === "yearly") return { billingCycle: "ADHOC", billingInterval: 1, frequency: "YEARLY" };
  if (cycle === "quarterly") return { billingCycle: "ADHOC", billingInterval: 1, frequency: "QUARTERLY" };
  return { billingCycle: "MONTHLY", billingInterval: 1, frequency: "MONTHLY" };
}

/** A first-month offer (intro or admin) covers this many days; renewals then follow the plan's own period. */
export const INTRO_PERIOD_DAYS = 30;

/** PayU caps a UPI autopay mandate at this amount; a larger mandate is set up by card autopay or paid each time. */
export const UPI_AUTOPAY_MAX = 15000;

export const exceedsUpiAutopay = (amount: number) => amount > UPI_AUTOPAY_MAX;

/*
 * The most a teacher's PayU mandate lets Testkart debit at once, set per plan
 * and period above the plan price. Any other plan (custom Business, older
 * monthly plans) is authorized for its own price. Mandates already registered
 * keep the limit they were set up with.
 */
const MANDATE_LIMITS: Record<string, Partial<Record<PlanBillingCycle, number>>> = {
  Starter: { quarterly: 5000, yearly: 6000 },
  Individual: { quarterly: 12000, yearly: 30000 },
};

export function mandateLimit(plan: { name: string; price: string | number; billingCycle: string; durationDays: number }): number {
  const base = /^(Starter|Individual)\b/.exec(plan.name)?.[1];
  const limit = base ? MANDATE_LIMITS[base][planBillingCycle(plan)] : undefined;
  return Math.max(Number(plan.price), limit ?? 0);
}