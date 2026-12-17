import { z } from "zod";
import superjson from "superjson";
import type { AgreementExpiryMode, AgreementSubscription } from "../../../helpers/educationAgreementExpiry";
export const schema = z.object({ teacherId: z.coerce.number().int().positive() });
export type OutputType = { marketplace: number | null; websiteApp: number | null; note: string;
  expiryMode: AgreementExpiryMode; expiresAt: Date | null; subscriptionId: number | null;
  currentSubscription: AgreementSubscription | null; status: "active" | "expired"; websiteApproved: boolean; appApproved: boolean; createdAt: Date | null };
export async function getEducationFeeAgreement(teacherId: number, init?: RequestInit): Promise<OutputType> {
  const res = await fetch("/_api/admin/subscriptions/education-fee-agreement?teacherId=" + teacherId, init);
  const data = superjson.parse<OutputType & { error?: string }>(await res.text());
  if (!res.ok) throw new Error(data.error || "Could not load agreement");
  return data;
}