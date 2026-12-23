import { createHash, randomUUID } from "crypto";
import { z } from "zod";
import type { AppCallContext } from "@floot/apps";
import { appCallError } from "@floot/apps";
import { PAYU_MODE } from "./_publicConfigs";
import { claimEmailStatus, startClaimEmails, stopClaimEmails, type ClaimEmailStatus } from "./importedAccountClaimEmail";

export type PayuAutopayTestFormInput = {
  amount: number;
  billingCycle: "ADHOC" | "MONTHLY" | "YEARLY";
  /** The mandate limit; defaults to amount. Set it higher to mirror a Rs 1 intro charge against the plan price. */
  billingAmount?: number;
  productInfo?: string;
  firstname?: string;
  email?: string;
  phone?: string;
};

export type PayuAutopayTestForm = {
  payuUrl: string;
  fields: Record<string, string>;
};

export type ImportedAccountClaimEmailInput = {
  /** Leave out to only count who is next. */
  send?: boolean;
  /** Ends the running batch. */
  stop?: boolean;
  /** People in the batch, 1 to 600 and at most 60 an hour. Defaults to 100. */
  limit?: number;
  /** Hours to spread the batch over, 0.5 to 12. Defaults to 5. */
  hours?: number;
  /** Only people last active on their old platform on or after this date (YYYY-MM-DD). */
  activeSince?: string;
};

/**
 * Counts the unclaimed imported accounts still to be emailed and, with send, starts the next batch of claim
 * emails, spread unevenly over the given hours. Owner-only.
 */
export async function emailImportedAccountClaims(
  input: ImportedAccountClaimEmailInput,
  ctx: AppCallContext
): Promise<ClaimEmailStatus & { queued: number; endAt: string | null }> {
  if (!ctx.caller.sameOwner) throw appCallError("Not allowed");
  if (input?.stop === true) await stopClaimEmails();
  else if (input?.send === true) {
    return startClaimEmails({ limit: input.limit, hours: input.hours, activeSince: input.activeSince });
  }
  return { ...(await claimEmailStatus(input?.activeSince)), queued: 0, endAt: null };
}

const inputSchema = z.object({
  amount: z.number().positive().max(15000),
  billingCycle: z.enum(["ADHOC", "MONTHLY", "YEARLY"]),
  billingAmount: z.number().positive().max(15000).optional(),
  productInfo: z.string().max(100).optional(),
  firstname: z.string().max(60).optional(),
  email: z.string().email().optional(),
  phone: z.string().regex(/^\d{10}$/).optional(),
});

const istDate = (offsetYears = 0) => {
  const d = new Date(Date.now() + 330 * 60000);
  d.setUTCFullYear(d.getUTCFullYear() + offsetYears);
  return d.toISOString().slice(0, 10);
};

/**
 * Signs a PayU autopay (SI) checkout form exactly as the teacher plan checkout
 * (payment/payu/recurring/create-mandate) does, for checking which payment methods
 * PayU offers per billingCycle. Records nothing: a payment made on it returns to the
 * mandate callback as an unknown txnid and activates no plan. Owner-only.
 */
export async function buildPayuAutopayTestForm(
  input: PayuAutopayTestFormInput,
  ctx: AppCallContext
): Promise<PayuAutopayTestForm> {
  if (!ctx.caller.sameOwner) throw appCallError("Not allowed");
  const args = inputSchema.parse(input);
  const key = process.env.PAYU_MERCHANT_KEY;
  const salt = process.env.PAYU_MERCHANT_SALT;
  if (!key || !salt) throw new Error("PayU is not configured.");

  const txnid = `tk-sitest-${randomUUID().replace(/-/g, "")}`;
  const amount = args.amount.toFixed(2);
  const productinfo = (args.productInfo ?? "Mandate for Teacher plan").replace(/\|/g, " ");
  const firstname = (args.firstname ?? "Teacher").replace(/\|/g, " ");
  const email = args.email ?? "payu-test@mail.testkart.in";
  const siDetails = JSON.stringify({
    billingAmount: (args.billingAmount ?? args.amount).toFixed(2),
    billingCycle: args.billingCycle,
    billingInterval: 1,
    paymentStartDate: istDate(),
    paymentEndDate: istDate(5),
    billingCurrency: "INR",
  });
  const hash = createHash("sha512")
    .update(`${key}|${txnid}|${amount}|${productinfo}|${firstname}|${email}|||||||||||${siDetails}|${salt}`)
    .digest("hex");
  const callback = "https://testkart.in/_api/payment/payu/recurring/mandate-callback";

  return {
    payuUrl: PAYU_MODE !== "production" ? "https://test.payu.in/_payment" : "https://secure.payu.in/_payment",
    fields: {
      key,
      txnid,
      amount,
      productinfo,
      firstname,
      email,
      phone: args.phone ?? "9999999999",
      surl: callback,
      furl: callback,
      hash,
      si: "1",
      si_details: siDetails,
      api_version: "7",
    },
  };
}
