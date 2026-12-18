import { db } from "./db";
import { Kysely, Transaction } from "kysely";
import { DB } from "./schema";
import {
  buildTeacherSaleSettlementSql,
  buildTeacherWithdrawalsSql,
  buildTeacherSponsoredDeductionsSql,
  buildTeacherPrizeDeductionsSql,
  buildTeacherSubscriptionWalletPaymentsSql,
  buildTeacherCampaignCreditsSql,
} from "./teacherEarningsSql";

export type TeacherBalanceBreakdown = {
  totalEarned: number;
  heldSales: number;
  nextReleaseAt: Date | null;
  /** Campaign bonuses credited by admins; added to the balance on top of totalEarned. */
  totalCampaignBonuses: number;
  totalWithdrawn: number;
  totalPendingWithdrawals: number;
  totalSponsored: number;
  totalPrizeDeductions: number;
  totalSubscriptionWalletPayments: number;
  /** Unclamped; negative when commitments already exceed earnings. */
  rawBalance: number;
  availableBalance: number;
  breakdown: {
    sales: { count: number; amount: number };
    withdrawals: { count: number; amount: number };
    sponsored: { count: number; amount: number };
    prizes: { count: number; amount: number };
    subscriptionPayments: { count: number; amount: number };
  };
};

/**
 * Calculates the full balance breakdown for a teacher.
 * Formula: availableBalance = releasedSales + totalCampaignBonuses - totalWithdrawn
 *   - totalPendingWithdrawals - totalSponsored - totalPrizeDeductions
 *   - totalSubscriptionWalletPayments
 *
 * Pending withdrawal requests are subtracted so money already requested can't
 * also be spent on sponsorships, plans or prize pools. Callers that debit the
 * balance should take lockWallet first and pass the same trx here.
 *
 * All the underlying math lives in helpers/teacherEarningsSql.tsx — the same
 * builders back the teacher-facing earnings page and every admin dashboard
 * that shows earnings/balance, so they can't drift out of sync the way they
 * did historically. Don't re-derive this logic here; extend the shared file
 * instead.
 */
export async function getTeacherAvailableBalance(
  teacherId: number,
  trx?: Transaction<DB> | Kysely<DB>
): Promise<TeacherBalanceBreakdown> {
  const queryBuilder = trx ?? db;

  const [
    earningsResult,
    withdrawalsResult,
    pendingWithdrawalsResult,
    sponsoredResult,
    prizeDeductionsResult,
    subWalletResult,
    campaignResult,
  ] = await Promise.all([
    buildTeacherSaleSettlementSql(teacherId).execute(queryBuilder),
    buildTeacherWithdrawalsSql(teacherId, "completed", true).execute(queryBuilder),
    buildTeacherWithdrawalsSql(teacherId, "pending", true).execute(queryBuilder),
    buildTeacherSponsoredDeductionsSql(teacherId).execute(queryBuilder),
    buildTeacherPrizeDeductionsSql(teacherId).execute(queryBuilder),
    buildTeacherSubscriptionWalletPaymentsSql(teacherId).execute(queryBuilder),
    buildTeacherCampaignCreditsSql(teacherId).execute(queryBuilder),
    // Withdrawal/sponsored/prize row counts are display-only (no financial
    // math depends on them), so they're fetched with small direct counts
    // below rather than added to the shared SQL builders.
  ]);

  const [withdrawalsCountResult, sponsoredCountResult, prizesCountResult, subWalletCountResult] =
    await Promise.all([
      queryBuilder
        .selectFrom("teacherWithdrawals")
        .where("teacherId", "=", teacherId)
        .where("status", "=", "completed")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .executeTakeFirst(),
      queryBuilder
        .selectFrom("teacherSponsoredEnrollments")
        .where("teacherId", "=", teacherId)
        .where("paymentMethod", "=", "balance_deduction")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .executeTakeFirst(),
      queryBuilder
        .selectFrom("liveTests")
        .where("teacherId", "=", teacherId)
        .where((eb) =>
          eb.or([
            eb("prizeDistributionStatus", "=", "distributed"),
            eb.and([
              eb("prizeFundSource", "=", "teacher_wallet"),
              eb("prizeDistributionStatus", "=", "pending"),
            ]),
          ])
        )
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .executeTakeFirst(),
      queryBuilder
        .selectFrom("subscriptionTransactions")
        .where("teacherId", "=", teacherId)
        .where("paymentMethod", "=", "wallet")
        .where("status", "=", "completed")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .executeTakeFirst(),
    ]);

  const sales = earningsResult.rows[0];
  const totalEarned = Number(sales.total);
  const releasedSales = Number(sales.released);
  const heldSales = Math.round(Number(sales.held)*100)/100;
  const nextReleaseAt = sales.nextRelease ? new Date(sales.nextRelease) : null;
  const salesCount = Number(sales.count);
  const totalWithdrawn = Number(withdrawalsResult.rows[0]?.total ?? 0);
  const totalPendingWithdrawals = Number(pendingWithdrawalsResult.rows[0]?.total ?? 0);
  const totalSponsored = Number(sponsoredResult.rows[0]?.total ?? 0);
  const totalPrizeDeductions = Number(prizeDeductionsResult.rows[0]?.total ?? 0);
  const totalSubscriptionWalletPayments = Number(subWalletResult.rows[0]?.total ?? 0);
  const totalCampaignBonuses = Number(campaignResult.rows[0]?.total ?? 0);

  const withdrawalsCount = Number(withdrawalsCountResult?.count ?? 0);
  const sponsoredCount = Number(sponsoredCountResult?.count ?? 0);
  const prizesCount = Number(prizesCountResult?.count ?? 0);
  const subWalletCount = Number(subWalletCountResult?.count ?? 0);

  // Round to 2 decimal places to avoid floating-point drift
  const rawBalance =
    Math.round(
      (releasedSales +
        totalCampaignBonuses -
        totalWithdrawn -
        totalPendingWithdrawals -
        totalSponsored -
        totalPrizeDeductions -
        totalSubscriptionWalletPayments) *
        100
    ) / 100;
  const availableBalance = Math.max(0, rawBalance);

  return {
    heldSales,
    nextReleaseAt,
    totalEarned,
    totalCampaignBonuses,
    totalWithdrawn,
    totalPendingWithdrawals,
    totalSponsored,
    totalPrizeDeductions,
    totalSubscriptionWalletPayments,
    rawBalance,
    availableBalance,
    breakdown: {
      sales: { count: salesCount, amount: totalEarned },
      withdrawals: { count: withdrawalsCount, amount: totalWithdrawn },
      sponsored: { count: sponsoredCount, amount: totalSponsored },
      prizes: { count: prizesCount, amount: totalPrizeDeductions },
      subscriptionPayments: { count: subWalletCount, amount: totalSubscriptionWalletPayments },
    },
  };
}
