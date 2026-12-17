import { db } from "./db";
import type { Transaction, Kysely } from "kysely";
import type { DB } from "./schema";
import type { AgreementSubscription } from "./educationAgreementExpiry";
/** Read only: identify a teacher's current paid term for agreement documentation. */
export async function getEducationAgreementSubscription(teacherId: number, query: Transaction<DB> | Kysely<DB> = db): Promise<AgreementSubscription | null> {
  const row = await query.selectFrom("teacherSubscriptions as s").innerJoin("subscriptionPlans as p", "s.planId", "p.id")
    .select(["s.id", "p.name", "s.endDate"]).where("s.teacherId", "=", teacherId)
    .where("s.status", "=", "active").where("s.endDate", ">", new Date()).where("p.price", ">", "0")
    .where(eb => eb.or([eb("s.paymentMethod", "is", null), eb("s.paymentMethod", "!=", "admin_trial")]))
    .executeTakeFirst();
  return row?.endDate ? { id: row.id, name: row.name, endDate: row.endDate } : null;
}