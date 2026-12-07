import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";
import { jsonbParam } from "../../../helpers/jsonbParam";
import { PLAN_LIMITS } from "../../../helpers/planLimits";
import { schema, type OutputType } from "./update_POST.schema";

const BUSINESS_FEATURES = [
  "Unlimited publishing, promo codes and sponsorships",
  "Unlimited AI-generated questions",
  "Custom branded mobile app",
  `${PLAN_LIMITS.Business.support} support`,
];

/*
 * Moves a Business application along. Approving creates the teacher's own
 * Business plan, kept off sale (is_active false) so only that teacher can buy
 * it (helpers/purchasablePlan); approving again reprices that same plan.
 */
export async function handle(request: Request): Promise<Response> {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    const input = schema.parse(superjson.parse(await request.text()));

    const output = await db.transaction().execute(async (trx): Promise<OutputType> => {
      const app = await trx
        .selectFrom("businessApplications as ba")
        .innerJoin("teachers as t", "t.id", "ba.teacherId")
        .select(["ba.id", "ba.status", "ba.planId", "ba.teacherId", "t.displayName", "t.academyName"])
        .where("ba.id", "=", input.id)
        .forUpdate()
        .executeTakeFirst();
      if (!app) throw new Error("Application not found.");
      if (app.status === "rejected") throw new Error("This application was rejected. The teacher can apply again.");

      const reviewed = { reviewedBy: admin.id, reviewedAt: new Date(), updatedAt: new Date(), adminNote: input.adminNote || null };

      if (input.action !== "approve") {
        const status = input.action === "reject" ? "rejected" : "contacted";
        if (app.status === "approved" && status === "contacted") throw new Error("This application is already approved.");
        await trx.updateTable("businessApplications").set({ ...reviewed, status }).where("id", "=", app.id).execute();
        return { id: app.id, status, planId: app.planId };
      }

      const durationDays = input.billingCycle === "yearly" ? 365 : 90;
      const label = app.academyName || app.displayName || `Teacher ${app.teacherId}`;
      const planValues = {
        price: input.price.toFixed(2),
        billingCycle: input.billingCycle,
        durationDays,
        platformFeePercentage: input.platformFeePercentage.toFixed(2),
      };

      let planId = app.planId;
      if (planId) {
        await trx.updateTable("subscriptionPlans").set(planValues).where("id", "=", planId).execute();
      } else {
        const plan = await trx
          .insertInto("subscriptionPlans")
          .values({
            ...planValues,
            name: `Business Plan - ${label}`.slice(0, 120),
            description: `Custom Business plan for ${label}`.slice(0, 250),
            features: jsonbParam(BUSINESS_FEATURES),
            isActive: false,
          })
          .returning("id")
          .executeTakeFirstOrThrow();
        planId = plan.id;
      }

      await trx
        .updateTable("businessApplications")
        .set({ ...reviewed, status: "approved", planId })
        .where("id", "=", app.id)
        .execute();
      return { id: app.id, status: "approved", planId };
    });

    return new Response(superjson.stringify(output));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: error.message }), { status: 401 });
    }
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Failed to update the application" }),
      { status: 400 }
    );
  }
}