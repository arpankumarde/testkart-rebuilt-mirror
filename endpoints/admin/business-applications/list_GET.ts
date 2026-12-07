import superjson from "superjson";
import { sql } from "kysely";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";
import type { BusinessApplicationSnapshot, BusinessApplicationStatus } from "../../../helpers/businessApplication";
import type { OutputType } from "./list_GET.schema";

export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);

    const rows = await db
      .selectFrom("businessApplications as ba")
      .innerJoin("teachers as t", "t.id", "ba.teacherId")
      .leftJoin("subscriptionPlans as sp", "sp.id", "ba.planId")
      .select([
        "ba.id",
        "ba.teacherId",
        "t.displayName as teacherName",
        "t.email as teacherEmail",
        "ba.status",
        "ba.note",
        "ba.adminNote",
        "ba.snapshot",
        "ba.createdAt",
        "ba.reviewedAt",
        "sp.id as planId",
        "sp.price as planPrice",
        "sp.billingCycle as planBillingCycle",
        "sp.durationDays as planDurationDays",
        "sp.platformFeePercentage as planFee",
        sql<boolean>`exists (
          select 1 from teacher_subscriptions ts
          where ts.teacher_id = ba.teacher_id and ts.plan_id = ba.plan_id
            and ts.status = 'active' and ts.end_date > now()
        )`.as("planActive"),
      ])
      .orderBy(sql`case ba.status when 'pending' then 0 when 'contacted' then 1 when 'approved' then 2 else 3 end`)
      .orderBy("ba.createdAt", "desc")
      .limit(200)
      .execute();

    const output: OutputType = {
      applications: rows.map((r) => ({
        id: r.id,
        teacherId: r.teacherId,
        teacherName: r.teacherName,
        teacherEmail: r.teacherEmail,
        status: r.status as BusinessApplicationStatus,
        note: r.note,
        adminNote: r.adminNote,
        snapshot: r.snapshot as unknown as BusinessApplicationSnapshot,
        createdAt: r.createdAt,
        reviewedAt: r.reviewedAt,
        plan:
          r.planId != null
            ? {
                id: r.planId,
                price: Number(r.planPrice),
                billingCycle: r.planBillingCycle ?? "quarterly",
                durationDays: r.planDurationDays ?? 90,
                platformFeePercentage: Number(r.planFee),
              }
            : null,
        planActive: r.planActive === true,
      })),
    };
    return new Response(superjson.stringify(output));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: error.message }), { status: 401 });
    }
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Failed to load applications" }),
      { status: 400 }
    );
  }
}