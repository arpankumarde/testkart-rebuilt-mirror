import { db } from "../../../helpers/db";
import { sponsoredProductValueRows } from "../../../helpers/sponsoredProductValueSql";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { OutputType, schema } from "./summary_GET.schema";
import superjson from "superjson";
import { sql } from "kysely";
import {
  teacherItemDiscountSql,
  buildTeacherNetEarningsSql,
  buildTeacherWithdrawalsSql,
  buildTeacherSponsoredDeductionsSql,
  buildTeacherPrizeDeductionsSql,
  buildTeacherSubscriptionWalletPaymentsSql,
  buildTeacherCampaignCreditsSql,
} from "../../../helpers/teacherEarningsSql";
import {
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  startOfQuarter,
  endOfQuarter,
  startOfYear,
  endOfYear,
  subDays,
  subWeeks,
  subMonths,
  subQuarters,
  subYears,
} from "date-fns";

export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);

    const url = new URL(request.url);
    const queryParams = Object.fromEntries(url.searchParams.entries());

    // Parse and validate input
    const input = schema.parse(queryParams);

    // Determine date range
    let startDate: Date | undefined;
    let endDate: Date | undefined;
    const now = new Date();

    switch (input.period) {
      case "today":
        startDate = startOfDay(now);
        endDate = endOfDay(now);
        break;
      case "yesterday":
        startDate = startOfDay(subDays(now, 1));
        endDate = endOfDay(subDays(now, 1));
        break;
      case "this_week":
        startDate = startOfWeek(now, { weekStartsOn: 1 });
        endDate = endOfWeek(now, { weekStartsOn: 1 });
        break;
      case "last_week":
        startDate = startOfWeek(subWeeks(now, 1), { weekStartsOn: 1 });
        endDate = endOfWeek(subWeeks(now, 1), { weekStartsOn: 1 });
        break;
      case "this_month":
        startDate = startOfMonth(now);
        endDate = endOfMonth(now);
        break;
      case "last_month":
        startDate = startOfMonth(subMonths(now, 1));
        endDate = endOfMonth(subMonths(now, 1));
        break;
      case "this_quarter":
        startDate = startOfQuarter(now);
        endDate = endOfQuarter(now);
        break;
      case "last_quarter":
        startDate = startOfQuarter(subQuarters(now, 1));
        endDate = endOfQuarter(subQuarters(now, 1));
        break;
      case "this_year":
        startDate = startOfYear(now);
        endDate = endOfYear(now);
        break;
      case "last_year":
        startDate = startOfYear(subYears(now, 1));
        endDate = endOfYear(subYears(now, 1));
        break;
      case "custom":
        if (input.startDate) startDate = startOfDay(new Date(input.startDate));
        if (input.endDate) endDate = endOfDay(new Date(input.endDate));
        break;
      case "all":
      default:
        // No date filtering
        break;
    }

    // --- Queries ---

    // Use the same order snapshot for sales and categories. Cumulative rounding
    // distributes checkout adjustments across net lines without losing paise.
    const revenueQuery=sql<Record<'total'|'commission'|'unknownFees'|'bundles'|'mocks'|'live'|'courses'|'notes'|'other',string>>`
WITH lines AS (
 SELECT o.id, o.total_amount AS paid, oi.id AS line_id,
 CASE WHEN o.bundle_id IS NOT NULL THEN 'bundle'
      WHEN oi.mock_test_id IS NOT NULL AND EXISTS (SELECT 1 FROM live_test_enrollments l WHERE l.payment_order_id=o.id) THEN 'live'
      WHEN oi.mock_test_id IS NOT NULL THEN 'mock'
      WHEN oi.course_id IS NOT NULL OR oi.live_course_id IS NOT NULL THEN 'course'
      WHEN oi.digital_product_id IS NOT NULL THEN 'notes' ELSE 'other' END AS product,
 greatest(0,coalesce(oi.price_at_purchase*oi.quantity,0)-coalesce(oi.discount_amount,0)) AS weight,
 CASE WHEN o.bundle_id IS NOT NULL THEN (o.total_amount+coalesce(o.tcoins_redeemed,0))*o.platform_fee_percentage/100
 ELSE (oi.price_at_purchase*oi.quantity-${teacherItemDiscountSql("oi","o")})*oi.platform_fee_percentage/100 END AS fee
 FROM orders o LEFT JOIN order_items oi ON oi.order_id=o.id AND o.bundle_id IS NULL
 WHERE o.status='completed' AND o.gateway_env IS DISTINCT FROM 'sandbox'
 AND o.payment_method <> 'teacher_sponsored'
 AND NOT EXISTS (SELECT 1 FROM teacher_sponsored_enrollments t WHERE t.order_id=o.id)
 ${startDate?sql`AND o.created_at >= ${startDate}`:sql``}
 ${endDate?sql`AND o.created_at <= ${endDate}`:sql``}
), shares AS (
 SELECT *,sum(weight) over(partition by id) AS basis,
 sum(weight) over(partition by id order by line_id) AS cumulative,
 row_number() over(partition by id order by line_id) AS rn FROM lines
), allocated AS (
 SELECT *,CASE WHEN basis>0 THEN round(paid*cumulative/basis,2)-round(paid*(cumulative-weight)/basis,2)
 WHEN rn=1 THEN paid ELSE 0 END AS amount FROM shares
)
SELECT coalesce(sum(paid) filter(where rn=1),0) AS total,
 coalesce(sum(fee),0) AS commission,
 count(*) filter(where fee is null and amount>0) AS unknown_fees,
 coalesce(sum(amount) filter(where product='bundle'),0) AS bundles,
 coalesce(sum(amount) filter(where product='mock'),0) AS mocks,
 coalesce(sum(amount) filter(where product='live'),0) AS live,
 coalesce(sum(amount) filter(where product='course'),0) AS courses,
 coalesce(sum(amount) filter(where product='notes'),0) AS notes,
 coalesce(sum(amount) filter(where product='other'),0) AS other FROM allocated`;

    // 2. Teacher Earnings (Flow metric: filtered by date) come from the same net earnings SQL the
    // teacher wallet uses, so only money a teacher has actually earned counts (held 1:1 classes,
    // ended live tests; nothing for live courses yet). The platform fee is the rest of revenue.
    const earningsWindow =
      startDate || endDate
        ? { start: startDate ?? new Date(0), end: endDate ? new Date(endDate.getTime() + 1) : undefined }
        : undefined;
    const windowEarningsQuery = buildTeacherNetEarningsSql(undefined, earningsWindow);

    // 3. Disbursed (Flow metric: filtered by date)
    let disbursedQuery = db
      .selectFrom("teacherWithdrawals")
      .select(db.fn.sum<string>("amount").as("total"))
      .where("status", "=", "completed");

    if (startDate) disbursedQuery = disbursedQuery.where("processedDate", ">=", startDate);
    if (endDate) disbursedQuery = disbursedQuery.where("processedDate", "<=", endDate);

    // 4. Teacher Wallet Balance (Stock metric: ALWAYS All-Time)
    // Built from the single shared formula in helpers/teacherEarningsSql.tsx, called here
    // with no teacher filter for a platform-wide total:
    // availableBalance = totalEarned + campaignBonuses - totalWithdrawn - totalSponsored - totalPrizeDeductions
    //   - totalSubscriptionWalletPayments
    // (This used to be a hand-copied version of the formula that only summed mock tests,
    // never subtracted subscription wallet payments, and didn't exclude teacher-sponsored
    // orders from earnings — all three silently overstated the platform-wide wallet balance.)
    const allTimeEarningsQuery = buildTeacherNetEarningsSql();
    const allTimeWithdrawalsQuery = buildTeacherWithdrawalsSql(undefined, "completed");
    const allTimeSponsoredQuery = buildTeacherSponsoredDeductionsSql();
    const allTimePrizeDeductionsQuery = buildTeacherPrizeDeductionsSql();
    const allTimeSubscriptionWalletPaymentsQuery = buildTeacherSubscriptionWalletPaymentsSql();
    const allTimeCampaignCreditsQuery = buildTeacherCampaignCreditsSql();

    // 5. Pending Withdrawals (Stock metric: ALWAYS All-Time)
    const pendingWithdrawalsQuery = db
      .selectFrom("teacherWithdrawals")
      .select(db.fn.sum<string>("amount").as("total"))
      .where("status", "=", "pending");

    // 6. Subscription Revenue (Flow metric: filtered by date)
    let subscriptionRevenueQuery = db
      .selectFrom("subscriptionTransactions")
      .select(db.fn.sum<string>("amount").as("total"))
      .where("status", "=", "completed");

    if (startDate) subscriptionRevenueQuery = subscriptionRevenueQuery.where("transactionDate", ">=", startDate);
    if (endDate) subscriptionRevenueQuery = subscriptionRevenueQuery.where("transactionDate", "<=", endDate);

    // 7. Active Paid Subscriptions Count (Stock metric: ALWAYS All-Time)
    const activePaidSubscriptionsQuery = db
      .selectFrom("teacherSubscriptions")
      .innerJoin("subscriptionPlans", "subscriptionPlans.id", "teacherSubscriptions.planId")
      .select(db.fn.countAll<string>().as("count"))
      .where("teacherSubscriptions.status", "=", "active")
      .where("subscriptionPlans.price", ">", "0");

    // 8. Total Active Subscriptions Count (Stock metric: ALWAYS All-Time)
    const totalActiveSubscriptionsQuery = db
      .selectFrom("teacherSubscriptions")
      .select(db.fn.countAll<string>().as("count"))
      .where("status", "=", "active");

    // 9. Completed Subscription Transactions Count (Flow metric: filtered by date)
    let subscriptionTransactionsCountQuery = db
      .selectFrom("subscriptionTransactions")
      .select(db.fn.countAll<string>().as("count"))
      .where("status", "=", "completed");

    if (startDate) subscriptionTransactionsCountQuery = subscriptionTransactionsCountQuery.where("transactionDate", ">=", startDate);
    if (endDate) subscriptionTransactionsCountQuery = subscriptionTransactionsCountQuery.where("transactionDate", "<=", endDate);

    // 10. Failed Subscription Transactions Count (Flow metric: filtered by date)
    let failedSubscriptionTransactionsCountQuery = db
      .selectFrom("subscriptionTransactions")
      .select(db.fn.countAll<string>().as("count"))
      .where("status", "=", "failed");

    if (startDate) failedSubscriptionTransactionsCountQuery = failedSubscriptionTransactionsCountQuery.where("transactionDate", ">=", startDate);
    if (endDate) failedSubscriptionTransactionsCountQuery = failedSubscriptionTransactionsCountQuery.where("transactionDate", "<=", endDate);


    // 12. Sponsored Revenue (Flow metric: filtered by date)
    // Sum of commission_amount from teacher_sponsored_enrollments for balance_deduction and online_payment
    let sponsoredRevenueQuery = db
      .selectFrom("teacherSponsoredEnrollments")
      .select(db.fn.sum<string>("commissionAmount").as("total"))
      .where("paymentMethod", "in", ["balance_deduction", "online_payment"]);

    if (startDate) sponsoredRevenueQuery = sponsoredRevenueQuery.where("enrolledAt", ">=", startDate);
    if (endDate) sponsoredRevenueQuery = sponsoredRevenueQuery.where("enrolledAt", "<=", endDate);

    // Independent, non-revenue sponsorship product value, using the same scope as the dashboard.
    const sponsoredValueQuery = sql<{ value: string; count: string }>`
      SELECT coalesce(sum(product_value), 0) AS value, count(*) AS count
      FROM (${sponsoredProductValueRows}) src
      WHERE true
      ${startDate ? sql`AND enrolled_at >= ${startDate}` : sql``}
      ${endDate ? sql`AND enrolled_at <= ${endDate}` : sql``}
    `;

    // 13. Student wallet balance (Stock metric: ALWAYS All-Time)
    // Matches getStudentAvailableBalance helper formula:
    // availableBalance = totalCredits - totalWithdrawn(completed+pending) - totalPurchaseDebits

    // 13a. Credits: prize_credit + prize_lock_refund transactions
    const studentCreditsQuery = db
      .selectFrom("studentWalletTransactions")
      .select(db.fn.sum<string>("amount").as("total"))
      .where("transactionType", "in", ["prize_credit", "prize_lock_refund"])
      .executeTakeFirst();

    // 13b. Withdrawals: both completed and pending
    const studentWithdrawalsQuery = db
      .selectFrom("studentWithdrawals")
      .select(db.fn.sum<string>("amount").as("total"))
      .where("status", "in", ["completed", "pending"])
      .executeTakeFirst();

    // 13c. Purchase debits
    const studentPurchaseDebitsQuery = db
      .selectFrom("studentWalletTransactions")
      .select(db.fn.sum<string>("amount").as("total"))
      .where("transactionType", "=", "purchase_debit")
      .executeTakeFirst();

    // 14. Student pending withdrawals (Stock metric: ALWAYS All-Time)
    const studentPendingWithdrawalsQuery = db
      .selectFrom("studentWithdrawals")
      .select(db.fn.sum<string>("amount").as("total"))
      .where("status", "=", "pending")
      .executeTakeFirst();

    // Execute all queries in parallel
    const [
      revenueResult,
      windowEarningsResult,
      disbursedResult,
      allTimeEarningsResult,
      allTimeWithdrawalsResult,
      allTimeSponsoredResult,
      allTimePrizeDeductionsResult,
      allTimeSubscriptionWalletPaymentsResult,
      pendingWithdrawalsResult,
      subscriptionRevenueResult,
      activePaidSubscriptionsResult,
      totalActiveSubscriptionsResult,
      subscriptionTransactionsCountResult,
      failedSubscriptionTransactionsCountResult,
      sponsoredRevenueResult,
      sponsoredValueResult,
      studentCreditsResult,
      studentWithdrawalsResult,
      studentPurchaseDebitsResult,
      studentPendingWithdrawalsResult,
      allTimeCampaignCreditsResult,
    ] = await Promise.all([
      revenueQuery.execute(db),
      windowEarningsQuery.execute(db),
      disbursedQuery.executeTakeFirst(),
      allTimeEarningsQuery.execute(db),
      allTimeWithdrawalsQuery.execute(db),
      allTimeSponsoredQuery.execute(db),
      allTimePrizeDeductionsQuery.execute(db),
      allTimeSubscriptionWalletPaymentsQuery.execute(db),
      pendingWithdrawalsQuery.executeTakeFirst(),
      subscriptionRevenueQuery.executeTakeFirst(),
      activePaidSubscriptionsQuery.executeTakeFirst(),
      totalActiveSubscriptionsQuery.executeTakeFirst(),
      subscriptionTransactionsCountQuery.executeTakeFirst(),
      failedSubscriptionTransactionsCountQuery.executeTakeFirst(),
      sponsoredRevenueQuery.executeTakeFirst(),
      sponsoredValueQuery.execute(db),
      studentCreditsQuery,
      studentWithdrawalsQuery,
      studentPurchaseDebitsQuery,
      studentPendingWithdrawalsQuery,
      allTimeCampaignCreditsQuery.execute(db),
    ]);

    // Parse results
    const sales=revenueResult.rows[0];
    const totalRevenue = Number(sales.total);
    const totalTeacherEarnings = Math.round(parseFloat(windowEarningsResult.rows[0]?.total || "0") * 100) / 100;
    const totalPlatformFee = Math.round((totalRevenue - totalTeacherEarnings) * 100) / 100;
    const totalDisbursed = parseFloat(disbursedResult?.total || "0");

    const allTimeEarnings = parseFloat(allTimeEarningsResult.rows[0]?.total || "0");
    const allTimeWithdrawals = parseFloat(allTimeWithdrawalsResult.rows[0]?.total || "0");
    const allTimeSponsored = parseFloat(allTimeSponsoredResult.rows[0]?.total || "0");
    const totalPrizeDeductions = parseFloat(allTimePrizeDeductionsResult.rows[0]?.total || "0");
    const allTimeSubscriptionWalletPayments = parseFloat(allTimeSubscriptionWalletPaymentsResult.rows[0]?.total || "0");
    const campaignBonusesCredited = parseFloat(allTimeCampaignCreditsResult.rows[0]?.total || "0");
    const totalTeacherWalletBalance = Math.max(
      0,
      Math.round(
        (allTimeEarnings + campaignBonusesCredited - allTimeWithdrawals - allTimeSponsored - totalPrizeDeductions - allTimeSubscriptionWalletPayments) * 100
      ) / 100
    );

    const totalPendingWithdrawals = parseFloat(pendingWithdrawalsResult?.total || "0");
    const subscriptionRevenue = parseFloat(subscriptionRevenueResult?.total || "0");
    const activePaidSubscriptionsCount = parseInt(activePaidSubscriptionsResult?.count || "0", 10);
    const totalSubscriptionsCount = parseInt(totalActiveSubscriptionsResult?.count || "0", 10);
    const subscriptionTransactionsCount = parseInt(subscriptionTransactionsCountResult?.count || "0", 10);
    const failedSubscriptionTransactionsCount = parseInt(failedSubscriptionTransactionsCountResult?.count || "0", 10);

    const regularMockTestRevenue=Number(sales.mocks);
    const liveTestRevenue=Number(sales.live);
    const courseRevenue=Number(sales.courses);
    const digitalProductRevenue=Number(sales.notes);
    const otherRevenue=Number(sales.other);
    const sponsoredRevenue = parseFloat(sponsoredRevenueResult?.total || "0");

    const studentCredits = parseFloat(studentCreditsResult?.total || "0");
    const studentWithdrawn = parseFloat(studentWithdrawalsResult?.total || "0");
    const studentPurchaseDebits = parseFloat(studentPurchaseDebitsResult?.total || "0");
    const studentWalletBalance = Math.max(
      0,
      Math.round((studentCredits - studentWithdrawn - studentPurchaseDebits) * 100) / 100
    );
    const studentPendingWithdrawals = parseFloat(studentPendingWithdrawalsResult?.total || "0");

    const output: OutputType = {
      totalRevenue,
      totalPlatformFee,
      totalTeacherEarnings,
      totalDisbursed,
      totalTeacherWalletBalance,
      totalPendingWithdrawals,
      subscriptionRevenue,
      activePaidSubscriptionsCount,
      totalSubscriptionsCount,
      subscriptionTransactionsCount,
      failedSubscriptionTransactionsCount,
      bundleRevenue:Number(sales.bundles),
      recordedCommission:Number(sales.commission),
      unknownFees:Number(sales.unknownFees),
      regularMockTestRevenue,
      liveTestRevenue,
      courseRevenue,
      digitalProductRevenue,
      otherRevenue,
      sponsoredRevenue,
      sponsoredProductValue: Number(sponsoredValueResult.rows[0]?.value ?? 0),
      sponsoredEnrollments: Number(sponsoredValueResult.rows[0]?.count ?? 0),
      studentWalletBalance,
      studentPendingWithdrawals,
      campaignBonusesCredited,
    };

    return new Response(superjson.stringify(output), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error fetching finance summary:", error);
    const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 500,
    });
  }
}
