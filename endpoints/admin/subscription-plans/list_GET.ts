import { OutputType } from "./list_GET.schema";
import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { YEARLY_CATALOGUE } from "../../../helpers/yearlyTeacherCatalogue";

export async function handle(request: Request) {
  try {
    await getAdminServerSessionOrThrow(request);
    const plans = await db
      .selectFrom("subscriptionPlans")
      .selectAll()
      .orderBy("catalogVersion", "desc")
      .orderBy("isActive", "desc")
      .orderBy("price", "asc")
      .execute();

    const counts = await db.selectFrom("teacherSubscriptions")
      .select("planId")
      .select(eb => eb.fn.countAll<number>().as("n"))
      .where("status", "=", "active")
      .where("endDate", ">", new Date())
      .groupBy("planId")
      .execute();
    const byPlan = new Map(counts.map(row => [row.planId, Number(row.n)]));
    const output: OutputType = plans.map(plan => {
      const meta = plan.catalogVersion === 2 ? YEARLY_CATALOGUE.find(item => item.tier === plan.name) : undefined;
      return { ...plan, activeSubscriberCount: byPlan.get(plan.id) ?? 0,
        ...(meta ? {description: meta.description, features: [...meta.features]} : {}) };
    });
    return new Response(superjson.stringify(output));
  } catch (error) {
    return new Response(
      superjson.stringify({
        error: error instanceof Error ? error.message : "Failed to fetch subscription plans",
      }),
      { status: 400 }
    );
  }
}