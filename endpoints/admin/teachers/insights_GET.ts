import { sql } from "kysely";
import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { getTeacherAvailableBalance } from "../../../helpers/getTeacherAvailableBalance";
import { computeTeacherAnalyticsSales, computeTeacherAnalyticsSummary } from "../../../helpers/teacherAnalyticsCompute";
import { Row, get, num } from "../../../helpers/teacherAnalyticsTime";
import { schema, OutputType } from "./insights_GET.schema";

const json = (body: unknown, status = 200) =>
  new Response(superjson.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);

    const url = new URL(request.url);
    const { teacherId, range } = schema.parse({
      teacherId: url.searchParams.get("teacherId"),
      range: url.searchParams.get("range") ?? undefined,
    });

    const teacher = await db.selectFrom("teachers").select("id").where("id", "=", teacherId).executeTakeFirst();
    if (!teacher) return json({ error: "Teacher not found." }, 404);

    // Run one after another: each block already fans out on its own, and the
    // shared database serves the rest of the panel meanwhile.
    const summary = await computeTeacherAnalyticsSummary(teacherId, range);
    const sales = await computeTeacherAnalyticsSales(teacherId, range);
    const balance = await getTeacherAvailableBalance(teacherId);
    const audienceRows = await sql<Row>`
      SELECT
        (SELECT count(DISTINCT student_id) FROM (
           SELECT mte.student_id FROM mock_test_enrollments mte JOIN mock_tests mt ON mt.id = mte.mock_test_id WHERE mt.teacher_id = ${teacherId}
           UNION ALL
           SELECT ce.student_id FROM course_enrollments ce JOIN courses c ON c.id = ce.course_id WHERE c.teacher_id = ${teacherId}
           UNION ALL
           SELECT lte.student_id FROM live_test_enrollments lte JOIN live_tests lt ON lt.id = lte.live_test_id WHERE lt.teacher_id = ${teacherId}
           UNION ALL
           SELECT be.student_id FROM bundle_enrollments be JOIN course_bundles cb ON cb.id = be.bundle_id WHERE cb.teacher_id = ${teacherId}
           UNION ALL
           SELECT o.user_id FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN digital_products dp ON dp.id = oi.digital_product_id
             WHERE o.status = 'completed' AND dp.teacher_id = ${teacherId}
         ) all_students) AS students,
        (SELECT count(*) FROM teacher_follows WHERE teacher_id = ${teacherId}) AS followers
    `.execute(db);
    const audience = audienceRows.rows[0] ?? {};

    const output: OutputType = {
      teacherId,
      range,
      bucket: summary.bucket,
      generatedAt: new Date(),
      trackingSince: summary.trackingSince,
      kpis: summary.kpis,
      series: sales.series,
      byKind: sales.byKind,
      coupons: {
        redemptions: sales.coupons.redemptions,
        discount: sales.coupons.discount,
        topCodes: sales.coupons.topCodes,
      },
      wallet: {
        totalEarned: balance.totalEarned,
        totalCampaignBonuses: balance.totalCampaignBonuses,
        totalWithdrawn: balance.totalWithdrawn,
        totalPendingWithdrawals: balance.totalPendingWithdrawals,
        totalSponsored: balance.totalSponsored,
        totalPrizeDeductions: balance.totalPrizeDeductions,
        totalSubscriptionWalletPayments: balance.totalSubscriptionWalletPayments,
        availableBalance: balance.availableBalance,
        lifetimeSales: balance.breakdown.sales.count,
        withdrawalCount: balance.breakdown.withdrawals.count,
      },
      audience: {
        students: num(get(audience, "students")),
        followers: num(get(audience, "followers")),
      },
    };

    return json(output);
  } catch (error) {
    console.error("Error building admin teacher insights:", error);
    if (error instanceof Error && error.name === "NotAuthenticatedError") {
      return json({ error: "Not authenticated" }, 401);
    }
    if (error instanceof Error && error.name === "ForbiddenError") {
      return json({ error: error.message }, 403);
    }
    if (error instanceof Error && error.name === "ZodError") {
      return json({ error: "Invalid request" }, 400);
    }
    return json({ error: error instanceof Error ? error.message : "An unknown error occurred" }, 500);
  }
}