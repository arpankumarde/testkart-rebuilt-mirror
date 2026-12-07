import { z } from "zod";
import superjson from "superjson";
import { Selectable } from "kysely";
import { TeacherSubscriptions, SubscriptionPlans } from '../../../helpers/schema';

// No input schema needed for this GET request
export const schema = z.object({});

// OutputType matches what the endpoint returns: subscription fields + plan fields flattened
export type OutputType = Selectable<TeacherSubscriptions> & {
  planName: string;
  planPrice: number;
  planDurationDays: number;
  planBillingCycle: string;
  /** False for a plan taken off sale (e.g. monthly Starter): it renews while autopay stays on but cannot be bought again. */
  planOnSale: boolean;
  // The fee percentage actually applied to this teacher's sales right now -
  // matches getTeacherPlatformFee exactly, including falling back to the
  // standard rate once the plan is overdue (see renewalFailed below).
  platformFeePercentage: number;
  // What this plan's own listed rate is, regardless of whether it's
  // currently being honored - used to show "you're paying more than your
  // plan's rate" while a renewal is overdue.
  planPlatformFeePercentage: number;
  hasAccountFeeOverride: boolean;
  // True when this plan's renewal is overdue (past its end date, still
  // auto-renewing) and the most recent renewal charge on file failed -
  // e.g. the autopay mandate itself is still "active" at PayU but the
  // bank keeps declining the actual debit (insufficient funds etc).
  renewalFailed: boolean;
  lastFailureMessage: string | null;
};

export type SubscriptionStatusDetails = OutputType | null;

export const getTeacherSubscriptionStatus = async (
init?: RequestInit)
: Promise<SubscriptionStatusDetails> => {
  const result = await fetch(`/_api/teacher/subscription/status`, {
    method: "GET",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    }
  });

  if (!result.ok) {
    const errorObject = superjson.parse<{error: string;}>(
      await result.text()
    );
    throw new Error(errorObject.error);
  }

  return superjson.parse<SubscriptionStatusDetails>(await result.text());
};