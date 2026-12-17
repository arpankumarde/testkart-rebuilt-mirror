import { z } from "zod";
import superjson from "superjson";
import { endOfAgreementDay } from "../../../helpers/educationAgreementExpiry";
const rate = z.number().finite().min(0).max(100).refine(n => Math.abs(n * 100 - Math.round(n * 100)) < 0.000001, "Use up to two decimal places").nullable();
export const schema = z.object({ teacherId: z.number().int().positive(), marketplace: rate, websiteApp: rate,
  note: z.string().trim().max(500), expiryMode: z.enum(["none", "date", "subscription"]).default("none"),
  endDate: z.string().nullable().default(null), subscriptionId: z.number().int().positive().nullable().default(null),
  subscriptionEndsAt: z.string().datetime().nullable().default(null),
  websiteApproved: z.boolean().default(false), appApproved: z.boolean().default(false) }).superRefine((value, ctx) => {
    if (value.expiryMode === "date") {
      const expiry = value.endDate ? endOfAgreementDay(value.endDate) : null;
      if (!expiry || expiry <= new Date()) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["endDate"], message: "Choose today or a future end date." });
    } else if (value.endDate !== null) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["endDate"], message: "End date only applies to a custom date." });
    if (value.expiryMode === "subscription" && (!value.subscriptionId || !value.subscriptionEndsAt))
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["subscriptionId"], message: "Choose a current paid term." });
    if (value.expiryMode !== "subscription" && (value.subscriptionId !== null || value.subscriptionEndsAt !== null))
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["subscriptionId"], message: "Subscription reference only applies to a paid term." });
  });
export type InputType = z.infer<typeof schema>;
export type OutputType = { ok: true };
export async function postEducationFeeAgreement(input: InputType): Promise<OutputType> {
  const res = await fetch("/_api/admin/subscriptions/education-fee-agreement", { method: "POST",
    headers: { "Content-Type": "application/json" }, body: superjson.stringify(input) });
  const data = superjson.parse<OutputType & { error?: string }>(await res.text());
  if (!res.ok) throw new Error(data.error || "Could not save agreement");
  return data;
}