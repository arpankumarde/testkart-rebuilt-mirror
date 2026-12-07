import { Kysely, Selectable, Transaction } from "kysely";
import { DB, SubscriptionPlans } from "./schema";

type Executor = Kysely<DB> | Transaction<DB>;

/*
 * The plan a teacher may check out with. Plans on sale (is_active) are open to
 * everyone. A plan taken off sale stays payable only by a teacher who is on it
 * with autopay still on, so a monthly Starter teacher can settle a failed
 * renewal; once their autopay is off they move to a plan on sale. A custom
 * Business plan (never on sale) is payable by the teacher it was approved for.
 */
export async function findPurchasablePlan(
  executor: Executor,
  planId: number,
  teacherId: number
): Promise<Selectable<SubscriptionPlans> | null> {
  const plan = await executor.selectFrom("subscriptionPlans").selectAll().where("id", "=", planId).executeTakeFirst();
  if (!plan) return null;
  if (plan.isActive) return plan;

  const offered = await executor
    .selectFrom("businessApplications")
    .select("id")
    .where("teacherId", "=", teacherId)
    .where("planId", "=", planId)
    .where("status", "=", "approved")
    .executeTakeFirst();
  if (offered) return plan;

  const legacy = await executor
    .selectFrom("teacherSubscriptions")
    .select("id")
    .where("teacherId", "=", teacherId)
    .where("planId", "=", planId)
    .where("status", "=", "active")
    .where("autoRenew", "=", true)
    .where("mandateStatus", "=", "active")
    .executeTakeFirst();
  return legacy ? plan : null;
}