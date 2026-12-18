import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { hasAdminModule } from "../../../helpers/adminPermissions";
import { getAssetLibraryStorage } from "../../../helpers/teacherAssetLibrary";
import { describeRecordedPlanRates } from "../../../helpers/adminPlanOverview";
import { getEducationFeeAgreementView } from "../../../helpers/educationFeeAgreementView";
import { loadSignupDetail } from "../../../helpers/signupOriginQuery";
import { schema, type OutputType } from "./account-overview_GET.schema";

const respond = (data: unknown, status = 200) => new Response(superjson.stringify(data), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
});

export async function handle(request: Request): Promise<Response> {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    const parsed = schema.safeParse({ teacherId: new URL(request.url).searchParams.get("teacherId") });
    if (!parsed.success) return respond({ error: "Invalid teacher." }, 400);
    const { teacherId } = parsed.data;
    const teacher = await db.selectFrom("teachers").select(["id", "platformFeeOverride"]).where("id", "=", teacherId).executeTakeFirst();
    if (!teacher) return respond({ error: "Teacher not found." }, 404);
    const billingVisible = hasAdminModule(admin.permissions, ["teacher_bank_details"]);
    const ratesVisible = hasAdminModule(admin.permissions, ["subscriptions"]);
    const [active, session, verification, storage, educationAgreement, signup] = await Promise.all([
      db.selectFrom("teacherSubscriptions as ts").innerJoin("subscriptionPlans as p", "p.id", "ts.planId")
        .select(["p.name", "p.catalogVersion", "p.billingCycle", "p.platformFeePercentage", "ts.platformFeeOverride", "ts.startDate", "ts.endDate", "ts.paymentMethod"])
        .where("ts.teacherId", "=", teacherId).where("ts.status", "=", "active").where("ts.endDate", ">", new Date())
        .orderBy("ts.createdAt", "desc").orderBy("ts.id", "desc").limit(1).executeTakeFirst(),
      db.selectFrom("sessions").where("sessions.userId", "=", teacherId)
        .where("sessions.impersonatorAdminId", "is", null)
        .where(({ not, exists, selectFrom }) => not(exists(selectFrom("mcpOauthTokens").select("mcpOauthTokens.id").whereRef("mcpOauthTokens.sessionId", "=", "sessions.id"))))
        .select(eb => [eb.fn.max("sessions.createdAt").as("lastSignIn"), eb.fn.max("sessions.lastAccessed").as("lastActivity")]).executeTakeFirst(),
      billingVisible ? db.selectFrom("teacherBankDetails").select("verificationStatus").where("teacherId", "=", teacherId).orderBy("updatedAt", "desc").limit(1).executeTakeFirst() : Promise.resolve(undefined),
      getAssetLibraryStorage(teacherId, true),
      ratesVisible ? getEducationFeeAgreementView(teacherId) : Promise.resolve(null),
      loadSignupDetail("teacher", teacherId),
    ]);
    const plan = { name: active?.name ?? "Free", billingCycle: active?.billingCycle ?? null, catalogVersion: active?.catalogVersion ?? null,
      startDate: active?.startDate ?? null, endDate: active?.endDate ?? null };
    const rates = ratesVisible ? describeRecordedPlanRates({ name: plan.name, catalogVersion: plan.catalogVersion,
      standard: active?.platformFeePercentage == null ? null : Number(active.platformFeePercentage),
      accountOverride: teacher.platformFeeOverride == null ? null : Number(teacher.platformFeeOverride),
      subscriptionOverride: active?.platformFeeOverride == null ? null : Number(active.platformFeeOverride),
      subscriptionIsTrial: active?.paymentMethod === "admin_trial" }) : null;
    const output: OutputType = { plan, rates, educationAgreement, lastRecordedSignIn: session?.lastSignIn ?? null,
      lastRecordedActivity: session?.lastActivity ?? null, billingVerification: verification?.verificationStatus ?? null, billingVisible, storage, signup };
    return respond(output);
  } catch (error) {
    console.error("Teacher account overview:", error);
    return respond({ error: "Could not load account overview." }, 403);
  }
}