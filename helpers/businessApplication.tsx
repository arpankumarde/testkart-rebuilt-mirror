import { sql } from "kysely";
import { db } from "./db";
import { getPlanUsage, type PlanUsage } from "./planUsage";
import { getTeacherPlanBaseName } from "./teacherPlanAccess";

export const BUSINESS_APPLICATION_STATUSES = ["pending", "contacted", "approved", "rejected"] as const;
export type BusinessApplicationStatus = (typeof BUSINESS_APPLICATION_STATUSES)[number];
export const OPEN_BUSINESS_STATUSES: BusinessApplicationStatus[] = ["pending", "contacted", "approved"];

export type BusinessApplicationSnapshot = {
  takenAt: string;
  teacher: {
    id: number;
    displayName: string | null;
    email: string | null;
    mobileNumber: string | null;
    slug: string | null;
    academyName: string | null;
    instituteType: string | null;
    location: string | null;
    websiteUrl: string | null;
    isVerified: boolean | null;
    joinedAt: string | null;
  };
  currentPlan: string;
  usage: PlanUsage;
  salesLast12Months: { orders: number; buyers: number; gross: number };
};

/** Everything the admin needs to price a Business plan, captured when the teacher applies. */
export async function buildBusinessSnapshot(teacherId: number): Promise<BusinessApplicationSnapshot> {
  const [teacher, currentPlan, usage, sales] = await Promise.all([
    db
      .selectFrom("teachers")
      .select([
        "id",
        "displayName",
        "email",
        "mobileNumber",
        "slug",
        "academyName",
        "instituteType",
        "location",
        "websiteUrl",
        "isVerified",
        "createdAt",
      ])
      .where("id", "=", teacherId)
      .executeTakeFirstOrThrow(),
    getTeacherPlanBaseName(teacherId),
    getPlanUsage(teacherId),
    sql<{ orders: string; buyers: string; gross: string }>`
      select count(distinct o.id) as orders,
             count(distinct o.user_id) as buyers,
             coalesce(sum(oi.price_at_purchase * coalesce(oi.quantity, 1) - coalesce(oi.discount_amount, 0)), 0) as gross
      from order_items oi
      join orders o on o.id = oi.order_id
      left join mock_tests mt on mt.id = oi.mock_test_id
      left join courses c on c.id = oi.course_id
      left join digital_products dp on dp.id = oi.digital_product_id
      where o.status = 'completed'
        and o.created_at >= now() - interval '12 months'
        and coalesce(mt.teacher_id, c.teacher_id, dp.teacher_id) = ${teacherId}
    `.execute(db),
  ]);

  const row = sales.rows[0];
  return {
    takenAt: new Date().toISOString(),
    teacher: {
      id: teacher.id,
      displayName: teacher.displayName,
      email: teacher.email,
      mobileNumber: teacher.mobileNumber,
      slug: teacher.slug,
      academyName: teacher.academyName,
      instituteType: teacher.instituteType,
      location: teacher.location,
      websiteUrl: teacher.websiteUrl,
      isVerified: teacher.isVerified,
      joinedAt: teacher.createdAt ? new Date(teacher.createdAt).toISOString() : null,
    },
    currentPlan,
    usage,
    salesLast12Months: {
      orders: Number(row?.orders ?? 0),
      buyers: Number(row?.buyers ?? 0),
      gross: Number(row?.gross ?? 0),
    },
  };
}

/** The teacher's latest application with the plan offered to them, if any. */
export async function getLatestBusinessApplication(teacherId: number) {
  const app = await db
    .selectFrom("businessApplications")
    .leftJoin("subscriptionPlans", "subscriptionPlans.id", "businessApplications.planId")
    .select([
      "businessApplications.id",
      "businessApplications.status",
      "businessApplications.createdAt",
      "subscriptionPlans.id as planId",
      "subscriptionPlans.name as planName",
      "subscriptionPlans.price as planPrice",
      "subscriptionPlans.durationDays as planDurationDays",
      "subscriptionPlans.billingCycle as planBillingCycle",
      "subscriptionPlans.platformFeePercentage as planFee",
    ])
    .where("businessApplications.teacherId", "=", teacherId)
    .orderBy("businessApplications.createdAt", "desc")
    .executeTakeFirst();
  if (!app) return null;

  const offer =
    app.status === "approved" && app.planId != null
      ? {
          id: app.planId,
          name: app.planName ?? "Business Plan",
          price: Number(app.planPrice),
          durationDays: app.planDurationDays ?? 30,
          billingCycle: app.planBillingCycle ?? "monthly",
          platformFeePercentage: Number(app.planFee),
        }
      : null;
  return { id: app.id, status: app.status as BusinessApplicationStatus, createdAt: app.createdAt, offer };
}