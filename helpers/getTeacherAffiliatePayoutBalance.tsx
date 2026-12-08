import { db } from "./db";
import { Kysely, Transaction, sql } from "kysely";
import { DB } from "./schema";

/** Withdrawal-only educational commissions. Never feed this into spendable balance. */
export async function getTeacherAffiliatePayoutBalance(
  teacherId: number,
  trx?: Transaction<DB> | Kysely<DB>,
  lockBank = false
) {
  const executor = trx ?? db;
  let bankQuery = executor.selectFrom("teacherBankDetails")
    .select(["verificationStatus", "affiliateAdultVerifiedAt", "affiliateAdultVerifiedBy"])
    .where("teacherId", "=", teacherId);
  if (lockBank) bankQuery = bankQuery.forUpdate();
  const bank = await bankQuery.executeTakeFirst();
  const eligible = bank?.verificationStatus === "verified" &&
    bank.affiliateAdultVerifiedAt != null && bank.affiliateAdultVerifiedBy != null;
  const totals = await sql<{credited:string; awaiting:string; withdrawn:string; reserved:string}>`
    SELECT
      (SELECT COALESCE(SUM(amount),0) FROM affiliate_reward_ledger WHERE student_id=${teacherId} AND owner_role='teacher' AND status='credited') AS credited,
      (SELECT COALESCE(SUM(amount),0) FROM affiliate_reward_ledger WHERE student_id=${teacherId} AND owner_role='teacher' AND status='pending') AS awaiting,
      (SELECT COALESCE(SUM(affiliate_amount),0) FROM teacher_withdrawals WHERE teacher_id=${teacherId} AND status='completed') AS withdrawn,
      (SELECT COALESCE(SUM(affiliate_amount),0) FROM teacher_withdrawals WHERE teacher_id=${teacherId} AND status='pending') AS reserved
  `.execute(executor);
  const row = totals.rows[0];
  const credited = Number(row.credited), awaiting = Number(row.awaiting);
  const withdrawn = Number(row.withdrawn), reserved = Number(row.reserved);
  const raw = Math.round((credited - withdrawn - reserved)*100)/100;
  return { credited, awaiting, withdrawn, reserved, raw, eligible, available: eligible ? Math.max(0,raw) : 0 };
}