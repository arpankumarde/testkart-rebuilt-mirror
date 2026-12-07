import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { OutputType } from "./status_GET.schema";
import superjson from "superjson";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";
import { DEFAULT_TEACHER_PLATFORM_FEE } from "../../../helpers/teacherPlatformFeeDefault";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId, teacherRole } = await getServerUserSession(request);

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

    const subscription = await db
      .selectFrom("teacherSubscriptions")
      .innerJoin(
        "subscriptionPlans",
        "teacherSubscriptions.planId",
        "subscriptionPlans.id"
      )
      .selectAll("teacherSubscriptions")
      .select([
        "subscriptionPlans.name as planName",
        "subscriptionPlans.price as planPrice",
        "subscriptionPlans.durationDays as planDurationDays",
        "subscriptionPlans.billingCycle as planBillingCycle",
        "subscriptionPlans.isActive as planOnSale",
        // Aliased separately from the teacherSubscriptions column of the
        // same underlying concept so neither one silently shadows the
        // other — the effective fee (below) picks whichever actually
        // applies instead of always showing the plan's default.
        "subscriptionPlans.platformFeePercentage as planPlatformFeePercentage",
      ])
      .where("teacherSubscriptions.teacherId", "=", effectiveTeacherId)
      .where("teacherSubscriptions.status", "=", "active")
      .orderBy("teacherSubscriptions.createdAt", "desc")
      .limit(1)
      .executeTakeFirst();

    if (!subscription) {
      return new Response(superjson.stringify(null));
    }

    const account = await db
      .selectFrom("teachers")
      .select("platformFeeOverride")
      .where("id", "=", effectiveTeacherId)
      .executeTakeFirst();
    const accountFeeOverride = account?.platformFeeOverride ?? null;

    // A renewal is "failed" from the teacher's point of view once this plan's
    // own period has run out, it's still trying to auto-renew, and the most
    // recent charge attempt against it didn't go through - regardless of
    // whether the mandate itself still shows "active" at PayU (a bounced
    // debit doesn't revoke the mandate, it just fails that one charge).
    const isOverdue = !!subscription.endDate && new Date(subscription.endDate) < new Date();

    // Same order - and same endDate-must-still-be-in-the-future rule - as
    // getTeacherPlatformFee, which is what actually gets charged on real
    // sales: a standing account rate on teachers.platformFeeOverride, then an
    // admin-granted per-cycle override, then the plan's own fee, but ONLY
    // while this period hasn't run out. Once overdue, real sales already
    // fall back to DEFAULT_TEACHER_PLATFORM_FEE regardless of what plan the
    // lapsed subscription row still says - this has to match that exactly,
    // or the billing page would quote a rate the teacher isn't actually
    // getting.
    const effectivePlatformFeePercentage =
      accountFeeOverride !== null
        ? Number(accountFeeOverride)
        : isOverdue
          ? DEFAULT_TEACHER_PLATFORM_FEE
          : subscription.platformFeeOverride !== null && subscription.platformFeeOverride !== undefined
            ? Number(subscription.platformFeeOverride)
            : Number(subscription.planPlatformFeePercentage);

    let renewalFailed = false;
    let lastFailureMessage: string | null = null;
    if (isOverdue && subscription.autoRenew && Number(subscription.planPrice) > 0) {
      const lastTxn = await db
        .selectFrom("subscriptionTransactions")
        .select(["status", "paymentErrorMessage", "notes"])
        .where("subscriptionId", "=", subscription.id)
        .orderBy("transactionDate", "desc")
        .limit(1)
        .executeTakeFirst();
      if (lastTxn && lastTxn.status === "failed") {
        renewalFailed = true;
        lastFailureMessage = lastTxn.paymentErrorMessage || lastTxn.notes || null;
      }
    }

    const output: OutputType = {
      ...subscription,
      planPrice: Number(subscription.planPrice),
      planOnSale: subscription.planOnSale === true,
      platformFeePercentage: effectivePlatformFeePercentage,
      planPlatformFeePercentage: Number(subscription.planPlatformFeePercentage),
      hasAccountFeeOverride: accountFeeOverride !== null,
      renewalFailed,
      lastFailureMessage,
    };

    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("Error fetching subscription status:", error);
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: error.message }), {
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