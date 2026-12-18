import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { OutputType } from "./list_GET.schema";
import superjson from "superjson";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";
import { getTeacherPlatformFee } from "../../../helpers/getTeacherPlatformFee";
import { sql } from "kysely";
import type { OrderSite } from "../../../helpers/orderAttribution";
import { saleReleaseAt, teacherItemDiscountSql, buildTeacherLiveSessionRowsSql } from "../../../helpers/teacherEarningsSql";

const teacherDiscount = () => teacherItemDiscountSql("order_items", "orders");

// A promo code only counts for a teacher's row when it took money off that row, so a
// Testkart-funded coupon does not show on it.
const couponFields = (code: string | null, discount: string | number | null) =>
  code && Number(discount) > 0 ? { couponCode: code, couponDiscount: Number(discount) } : {};

const soldOn = (storeId: number | null): OrderSite => (storeId === null ? "testkart" : "teachapp");

// A refunded sale stays listed, marked refunded and earning nothing, matching the balance.
const refundFields = (status: string, refundedAt: Date | null, refundReason: string | null) =>
  status === "refunded" ? { amountEarned: 0, isRefunded: true, refundedAt, refundReason } : {};

export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId, teacherRole } = await getServerUserSession(request);

    // Get teacher's current platform fee for bundle calculations (bundles don't store per-order fee)
    const platformFee = await getTeacherPlatformFee(effectiveTeacherId);

    // Block managers from owner-only features
    if (teacherRole === 'manager') {
      return new Response(superjson.stringify({ error: "Only account owners can access this feature" }), { status: 403 });
    }

    if (user.role !== "teacher" && user.role !== "admin") {
      return new Response(
        superjson.stringify({ error: "Unauthorized" }),
        { status: 403 }
      );
    }

    // Fetch mock test sales transactions
    const mockTestSalesData = await db
      .selectFrom("orders")
      .innerJoin("students", "orders.userId", "students.id")
      .innerJoin("orderItems", "orderItems.orderId", "orders.id")
      .innerJoin("mockTests", "orderItems.mockTestId", "mockTests.id")
      .leftJoin("promoCodes", "orders.promoCodeId", "promoCodes.id")
      .where("mockTests.teacherId", "=", effectiveTeacherId)
      .where("orders.status", "in", ["completed", "refunded"])
      .where((eb) => eb.or([eb("orders.paymentMethod", "is", null), eb("orders.paymentMethod", "!=", "teacher_sponsored")]))
      .where("orders.id", "not in", (eb) =>
        eb
          .selectFrom("teacherSponsoredEnrollments")
          .select("teacherSponsoredEnrollments.orderId")
          .where("teacherSponsoredEnrollments.orderId", "is not", null)
      )
      .select([
        "orders.id as orderId",
        "orders.createdAt as transactionDate",
        "mockTests.title as testTitle",
        "students.displayName as studentName",
        sql<boolean>`orders.total_amount > 0 AND order_items.price_at_purchase > COALESCE(order_items.discount_amount, 0)`.as("isPaidSale"),
        sql<string>`(order_items.price_at_purchase - ${teacherDiscount()})`.as("grossAmount"),
        "orderItems.platformFeePercentage",
        sql<string>`(order_items.price_at_purchase - ${teacherDiscount()}) * (1 - order_items.platform_fee_percentage / 100)`.as(
          "amountEarned"
        ),
        "promoCodes.code as couponCode",
        sql<string>`${teacherDiscount()}`.as("couponDiscount"),
        "orders.storeId",
        saleReleaseAt(sql`orders.paid_at`).as("releaseAt"),
        "orders.status as orderStatus",
        "orders.refundedAt",
        "orders.refundReason",
      ])
      .execute();

    // Fetch live test enrollment info for this teacher's orders to detect live test sales
    const liveTestOrderInfo = await db
      .selectFrom("liveTestEnrollments")
      .innerJoin("liveTests", "liveTestEnrollments.liveTestId", "liveTests.id")
      .where("liveTests.teacherId", "=", effectiveTeacherId)
      .where("liveTestEnrollments.paymentOrderId", "is not", null)
      .select([
        "liveTestEnrollments.paymentOrderId",
        "liveTests.endTime",
      ])
      .execute();

    // Map orderId -> whether the live test has ended
    const liveTestOrderMap = new Map<number, boolean>();
    const now = new Date();
    for (const row of liveTestOrderInfo) {
      if (row.paymentOrderId !== null) {
        liveTestOrderMap.set(row.paymentOrderId, new Date(row.endTime) < now);
      }
    }

    const mockTestSalesTransactions: OutputType = mockTestSalesData.map((row) => ({
      transactionDate: row.transactionDate,
      testTitle: row.testTitle,
      studentName: row.studentName,
      grossAmount: Number(row.grossAmount),
      isPaidSale: row.isPaidSale,
      platformFeePercentage: Number(row.platformFeePercentage),
      amountEarned: Number(row.amountEarned),
      transactionType: "sale" as const,
      soldOn: soldOn(row.storeId),
      releaseAt: row.releaseAt,
      isLiveTest: liveTestOrderMap.has(row.orderId),
      liveTestEnded: liveTestOrderMap.get(row.orderId) ?? false,
      ...couponFields(row.couponCode, row.couponDiscount),
      ...refundFields(row.orderStatus, row.refundedAt, row.refundReason),
    }));

    // Fetch course sales transactions
    const courseSalesData = await db
      .selectFrom("orders")
      .innerJoin("students", "orders.userId", "students.id")
      .innerJoin("orderItems", "orderItems.orderId", "orders.id")
      .innerJoin("courses", "orderItems.courseId", "courses.id")
      .leftJoin("promoCodes", "orders.promoCodeId", "promoCodes.id")
      .where("courses.teacherId", "=", effectiveTeacherId)
      .where("orders.status", "in", ["completed", "refunded"])
      .where((eb) => eb.or([eb("orders.paymentMethod", "is", null), eb("orders.paymentMethod", "!=", "teacher_sponsored")]))
      .where("orders.id", "not in", (eb) =>
        eb
          .selectFrom("teacherSponsoredEnrollments")
          .select("teacherSponsoredEnrollments.orderId")
          .where("teacherSponsoredEnrollments.orderId", "is not", null)
      )
      .select([
        "orders.createdAt as transactionDate",
        "courses.title as testTitle",
        "students.displayName as studentName",
        sql<boolean>`orders.total_amount > 0 AND order_items.price_at_purchase > COALESCE(order_items.discount_amount, 0)`.as("isPaidSale"),
        sql<string>`(order_items.price_at_purchase - ${teacherDiscount()})`.as("grossAmount"),
        "orderItems.platformFeePercentage",
        sql<string>`(order_items.price_at_purchase - ${teacherDiscount()}) * (1 - order_items.platform_fee_percentage / 100)`.as(
          "amountEarned"
        ),
        "promoCodes.code as couponCode",
        sql<string>`${teacherDiscount()}`.as("couponDiscount"),
        "orders.storeId",
        saleReleaseAt(sql`orders.paid_at`).as("releaseAt"),
        "orders.status as orderStatus",
        "orders.refundedAt",
        "orders.refundReason",
      ])
      .execute();

    const courseSalesTransactions: OutputType = courseSalesData.map(({ couponCode, couponDiscount, orderStatus, refundedAt, refundReason, storeId, ...row }) => ({
      ...row,
      grossAmount: Number(row.grossAmount),
      platformFeePercentage: Number(row.platformFeePercentage),
      amountEarned: Number(row.amountEarned),
      transactionType: "sale" as const,
      soldOn: soldOn(storeId),
      ...couponFields(couponCode, couponDiscount),
      ...refundFields(orderStatus, refundedAt, refundReason),
    }));

    // Fetch digital product sales transactions
    const digitalProductSalesData = await db
      .selectFrom("orders")
      .innerJoin("students", "orders.userId", "students.id")
      .innerJoin("orderItems", "orderItems.orderId", "orders.id")
      .innerJoin("digitalProducts", "orderItems.digitalProductId", "digitalProducts.id")
      .leftJoin("promoCodes", "orders.promoCodeId", "promoCodes.id")
      .where("digitalProducts.teacherId", "=", effectiveTeacherId)
      .where("orders.status", "in", ["completed", "refunded"])
      .where((eb) => eb.or([eb("orders.paymentMethod", "is", null), eb("orders.paymentMethod", "!=", "teacher_sponsored")]))
      .where("orders.id", "not in", (eb) =>
        eb
          .selectFrom("teacherSponsoredEnrollments")
          .select("teacherSponsoredEnrollments.orderId")
          .where("teacherSponsoredEnrollments.orderId", "is not", null)
      )
      .select([
        "orders.createdAt as transactionDate",
        "digitalProducts.title as testTitle",
        "students.displayName as studentName",
        sql<boolean>`orders.total_amount > 0 AND order_items.price_at_purchase > COALESCE(order_items.discount_amount, 0)`.as("isPaidSale"),
        sql<string>`(order_items.price_at_purchase - ${teacherDiscount()})`.as("grossAmount"),
        "orderItems.platformFeePercentage",
        sql<string>`(order_items.price_at_purchase - ${teacherDiscount()}) * (1 - order_items.platform_fee_percentage / 100)`.as(
          "amountEarned"
        ),
        "promoCodes.code as couponCode",
        sql<string>`${teacherDiscount()}`.as("couponDiscount"),
        "orders.storeId",
        saleReleaseAt(sql`orders.paid_at`).as("releaseAt"),
        "orders.status as orderStatus",
        "orders.refundedAt",
        "orders.refundReason",
      ])
      .execute();

    const digitalProductSalesTransactions: OutputType = digitalProductSalesData.map(({ couponCode, couponDiscount, orderStatus, refundedAt, refundReason, storeId, ...row }) => ({
      ...row,
      grossAmount: Number(row.grossAmount),
      platformFeePercentage: Number(row.platformFeePercentage),
      amountEarned: Number(row.amountEarned),
      transactionType: "sale" as const,
      soldOn: soldOn(storeId),
      ...couponFields(couponCode, couponDiscount),
      ...refundFields(orderStatus, refundedAt, refundReason),
    }));

    // Fetch bundle sales transactions
    const bundleSalesData = await db
      .selectFrom("orders")
      .innerJoin("students", "orders.userId", "students.id")
      .innerJoin("courseBundles", "orders.bundleId", "courseBundles.id")
      .leftJoin("promoCodes", "orders.promoCodeId", "promoCodes.id")
      .where("courseBundles.teacherId", "=", effectiveTeacherId)
      .where("orders.status", "in", ["completed", "refunded"])
      .where("orders.bundleId", "is not", null)
      .where((eb) => eb.or([eb("orders.paymentMethod", "is", null), eb("orders.paymentMethod", "!=", "teacher_sponsored")]))
      .where("orders.id", "not in", (eb) =>
        eb
          .selectFrom("teacherSponsoredEnrollments")
          .select("teacherSponsoredEnrollments.orderId")
          .where("teacherSponsoredEnrollments.orderId", "is not", null)
      )
      .select([
        "orders.createdAt as transactionDate",
        "courseBundles.title as testTitle",
        "students.displayName as studentName",
        sql<string>`orders.total_amount`.as("grossAmount"),
        "orders.platformFeePercentage",
        "promoCodes.code as couponCode",
        "orders.discountAmount as couponDiscount",
        "orders.storeId",
        saleReleaseAt(sql`orders.paid_at`).as("releaseAt"),
        "orders.status as orderStatus",
        "orders.refundedAt",
        "orders.refundReason",
      ])
      .execute();

    const bundleSalesTransactions: OutputType = bundleSalesData.map((row) => {
      const gross = Number(row.grossAmount);
      // Use the fee captured at time of sale when available; only fall back to the
      // teacher's current live fee for legacy orders that predate this column.
      const feePercentage =
        row.platformFeePercentage !== null && row.platformFeePercentage !== undefined
          ? Number(row.platformFeePercentage)
          : platformFee;
      return {
        transactionDate: row.transactionDate,
        testTitle: row.testTitle,
        studentName: row.studentName,
        grossAmount: gross,
        platformFeePercentage: feePercentage,
        amountEarned: gross * (1 - feePercentage / 100),
        transactionType: "sale" as const,
        soldOn: soldOn(row.storeId),
        releaseAt: row.releaseAt,
        ...couponFields(row.couponCode, row.couponDiscount),
        ...refundFields(row.orderStatus, row.refundedAt, row.refundReason),
      };
    });

    // Fetch withdrawal transactions
    const withdrawalData = await db
      .selectFrom("teacherWithdrawals")
      .where("teacherWithdrawals.teacherId", "=", effectiveTeacherId)
      .where("teacherWithdrawals.status", "=", "completed")
      .select([
        "teacherWithdrawals.processedDate as transactionDate",
        "teacherWithdrawals.amount",
        "teacherWithdrawals.notes",
      ])
      .execute();

    const withdrawalTransactions: OutputType = withdrawalData.map((row) => ({
      transactionDate: row.transactionDate,
      testTitle: "Payment Withdrawal",
      studentName: row.notes || "N/A",
      grossAmount: Number(row.amount),
      platformFeePercentage: 0,
      amountEarned: -Number(row.amount),
      transactionType: "withdrawal" as const,
    }));

    // Fetch sponsored enrollment transactions (both balance_deduction and online_payment)
    // LEFT JOIN on all content type tables to support all content types
    const sponsoredData = await db
      .selectFrom("teacherSponsoredEnrollments")
      // Left join, so a closed student account still shows the deduction the balance counts.
      .leftJoin("students", "teacherSponsoredEnrollments.studentId", "students.id")
      .leftJoin("mockTests", "teacherSponsoredEnrollments.mockTestId", "mockTests.id")
      .leftJoin("courses", "teacherSponsoredEnrollments.courseId", "courses.id")
      .leftJoin("digitalProducts", "teacherSponsoredEnrollments.digitalProductId", "digitalProducts.id")
      .leftJoin("courseBundles", "teacherSponsoredEnrollments.bundleId", "courseBundles.id")
      .where("teacherSponsoredEnrollments.teacherId", "=", effectiveTeacherId)
      .where("teacherSponsoredEnrollments.paymentMethod", "in", [
        "balance_deduction",
        "online_payment",
      ])
      .select([
        "teacherSponsoredEnrollments.enrolledAt as transactionDate",
        sql<string>`COALESCE(mock_tests.title, courses.title, digital_products.title, course_bundles.title, 'Unknown')`.as("contentTitle"),
        sql<string>`COALESCE(students.display_name, 'Deleted account')`.as("studentName"),
        "teacherSponsoredEnrollments.commissionAmount as grossAmount",
        "teacherSponsoredEnrollments.platformFeePercentage",
        "teacherSponsoredEnrollments.paymentMethod",
        "teacherSponsoredEnrollments.contentType",
      ])
      .execute();

    const sponsoredTransactions: OutputType = sponsoredData.map((row) => ({
      transactionDate: row.transactionDate,
      testTitle: row.contentTitle,
      studentName: row.studentName,
      grossAmount: Number(row.grossAmount),
      platformFeePercentage: Number(row.platformFeePercentage),
      // balance_deduction: deducted from wallet → show as negative amount
      // online_payment: paid externally via PayU → not from wallet, show as 0
      amountEarned: row.paymentMethod === 'balance_deduction' ? -Number(row.grossAmount) : 0,
      transactionType: "sponsored" as const,
    }));

    // Fetch prize deduction transactions (prize money paid out to winners of teacher's live tests)
    const prizeDistributionData = await db
      .selectFrom("liveTestPrizeDistributions")
      .innerJoin("liveTests", "liveTestPrizeDistributions.liveTestId", "liveTests.id")
      .innerJoin("students", "liveTestPrizeDistributions.studentId", "students.id")
      .where("liveTests.teacherId", "=", effectiveTeacherId)
      .select([
        "liveTestPrizeDistributions.createdAt as transactionDate",
        "liveTests.title as liveTestTitle",
        "liveTestPrizeDistributions.rank",
        "students.displayName as studentName",
        "liveTestPrizeDistributions.actualAmount",
      ])
      .execute();

    const prizeDeductionTransactions: OutputType = prizeDistributionData.map((row) => ({
      transactionDate: row.transactionDate,
      testTitle: `Prize - Rank ${row.rank}: ${row.liveTestTitle}`,
      studentName: row.studentName,
      grossAmount: Number(row.actualAmount),
      platformFeePercentage: 0,
      amountEarned: -Number(row.actualAmount),
      transactionType: "prize_deduction" as const,
    }));

    // Combine all transaction arrays
   // Fetch subscription wallet payment transactions (deductions from teacher's wallet for platform subscription)
    const subscriptionData = await db
      .selectFrom("subscriptionTransactions")
      .innerJoin("subscriptionPlans", "subscriptionTransactions.planId", "subscriptionPlans.id")
      .where("subscriptionTransactions.teacherId", "=", effectiveTeacherId)
      .where("subscriptionTransactions.paymentMethod", "=", "wallet")
      .where("subscriptionTransactions.status", "=", "completed")
      .select([
        "subscriptionTransactions.createdAt as transactionDate",
        "subscriptionPlans.name as planName",
        "subscriptionTransactions.transactionId",
        "subscriptionTransactions.amount",
      ])
      .execute();

    const subscriptionTransactions: OutputType = subscriptionData.map((row) => ({
      transactionDate: row.transactionDate,
      testTitle: `Subscription: ${row.planName}`,
      studentName: row.transactionId || "Wallet Payment",
      grossAmount: Number(row.amount),
      platformFeePercentage: 0,
      amountEarned: -Number(row.amount),
      transactionType: "subscription" as const,
    }));

    // Creator Bonus credits. A reversed bonus lists the credit and the reversal, matching the balance.
    const campaignData = await db
      .selectFrom("teacherCampaignClaims")
      .innerJoin("teacherCampaigns", "teacherCampaigns.id", "teacherCampaignClaims.campaignId")
      .leftJoin("mockTests", (join) =>
        join
          .onRef("mockTests.id", "=", "teacherCampaignClaims.contentId")
          .on("teacherCampaignClaims.contentType", "=", "mock_test")
      )
      .leftJoin("courses", (join) =>
        join
          .onRef("courses.id", "=", "teacherCampaignClaims.contentId")
          .on("teacherCampaignClaims.contentType", "=", "course")
      )
      .where("teacherCampaignClaims.teacherId", "=", effectiveTeacherId)
      .where("teacherCampaignClaims.status", "in", ["credited", "reversed"])
      .select([
        "teacherCampaignClaims.status",
        "teacherCampaignClaims.amount",
        "teacherCampaignClaims.creditedAt",
        "teacherCampaignClaims.reversedAt",
        "teacherCampaignClaims.reverseReason",
        "teacherCampaigns.title as campaignTitle",
        sql<string>`COALESCE(mock_tests.title, courses.title, 'Deleted item')`.as("contentTitle"),
      ])
      .execute();

    const campaignTransactions: OutputType = campaignData.flatMap((row) => {
      const amount = Number(row.amount);
      const credit = {
        transactionDate: row.creditedAt,
        testTitle: row.contentTitle,
        studentName: row.campaignTitle,
        grossAmount: amount,
        platformFeePercentage: 0,
        amountEarned: amount,
        transactionType: "campaign_bonus" as const,
      };
      if (row.status !== "reversed") return [credit];
      return [
        credit,
        {
          ...credit,
          transactionDate: row.reversedAt,
          studentName: `Reversed${row.reverseReason ? `: ${row.reverseReason}` : ""}`,
          amountEarned: -amount,
        },
      ];
    });

    // Held 1:1 sessions, group classes and live course classes: the same rows the balance counts.
    const liveSessionData = await sql<{
      soldAt: Date;
      title: string;
      studentName: string | null;
      gross: string;
      feePercentage: string;
      earnings: string;
      isPaidSale: boolean;
      releaseAt: Date | null;
    }>`
      SELECT live.sold_at, live.title, buyer.display_name AS student_name,
             (live.gross > 0 AND (live.order_id IS NULL OR paid_order.total_amount > 0)) AS is_paid_sale,
             ${saleReleaseAt(sql`(CASE WHEN live.order_id IS NULL THEN live.sold_at ELSE paid_order.paid_at END)`)} AS release_at,
             live.gross, live.fee_percentage, live.earnings
      FROM ${buildTeacherLiveSessionRowsSql(effectiveTeacherId)} live
      LEFT JOIN orders paid_order ON paid_order.id = live.order_id
      LEFT JOIN students buyer ON buyer.id = live.buyer_id
    `.execute(db);

    const liveSessionTransactions: OutputType = liveSessionData.rows.map((row) => ({
      transactionDate: row.soldAt,
      testTitle: row.title,
      studentName: row.studentName ?? "Deleted account",
      grossAmount: Number(row.gross),
      isPaidSale: row.isPaidSale,
      releaseAt: row.releaseAt,
      platformFeePercentage: Number(row.feePercentage),
      amountEarned: Number(row.earnings),
      transactionType: "sale" as const,
    }));

    const formPayments=await sql<{paidAt:Date;title:string;student:string;amount:string;rate:string;net:string;releaseAt:Date|null;status:string;refundedAt:Date|null}>`
      SELECT coalesce(o.paid_at,o.created_at) AS paid_at,r.form_title AS title,
             coalesce(s.display_name,'Deleted account') AS student,o.total_amount AS amount,
             o.platform_fee_percentage AS rate,o.status,o.refunded_at,
             round(o.total_amount*(1-o.platform_fee_percentage/100),2) AS net,
             ${saleReleaseAt(sql`o.paid_at`)} AS release_at
      FROM teach_form_responses r JOIN teach_forms f ON f.id=r.form_id
      JOIN orders o ON o.id=r.order_id LEFT JOIN students s ON s.id=o.user_id
      WHERE f.teacher_id=${effectiveTeacherId} AND o.status IN ('completed','refunded')
      AND o.total_amount=r.amount AND r.amount>0 AND o.gateway_env IS DISTINCT FROM 'sandbox'
    `.execute(db);
    const formTransactions:OutputType=formPayments.rows.map(r=>({
      transactionDate:r.paidAt,testTitle:r.title,studentName:r.student,grossAmount:Number(r.amount),
      platformFeePercentage:Number(r.rate),amountEarned:Number(r.net),transactionType:"sale",
      isPaidSale:true,soldOn:"teachapp",releaseAt:r.releaseAt,...refundFields(r.status,r.refundedAt,null)
    }));
    // Combine all transaction arrays
   const allTransactions: OutputType = [
      ...formTransactions,
      ...mockTestSalesTransactions,
      ...courseSalesTransactions,
       ...digitalProductSalesTransactions,
       ...bundleSalesTransactions,
       ...liveSessionTransactions,
       ...withdrawalTransactions,
      ...subscriptionTransactions,
       ...sponsoredTransactions,
       ...prizeDeductionTransactions,
       ...campaignTransactions,
     ];

    // Sort by transaction date descending (most recent first)
    allTransactions.sort((a, b) => {
      const dateA = a.transactionDate ? new Date(a.transactionDate).getTime() : 0;
      const dateB = b.transactionDate ? new Date(b.transactionDate).getTime() : 0;
      return dateB - dateA;
    });

    return new Response(superjson.stringify(allTransactions));
  } catch (error) {
        console.error("[earnings/list] Error fetching teacher's earnings:", error);

    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: "Not authenticated" }), {
        status: 401,
      });
    }
    if (error instanceof Error) {
      return new Response(superjson.stringify({ error: error.message }), {
        status: 400,
      });
    }
    return new Response(
      superjson.stringify({ error: "An unknown error occurred" }),
      { status: 500 }
    );
  }
}