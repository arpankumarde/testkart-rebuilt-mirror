import { Kysely, Transaction } from "kysely";
import { db } from "./db";
import { DB } from "./schema";
import {
  EXPIRY_PLANS_OFF_MESSAGE,
  EXPIRY_PLANS_REQUIRED_MESSAGE,
  NOTE_THUMBNAIL_REQUIRED_MESSAGE,
  PLAN_LIMITS,
  applyLimitOverrides,
  hasLimitOverrides,
  isUnderLimit,
  parseLimitOverrides,
  promoCodeLimitMessage,
  publishLimitMessage,
  sponsorshipLimitMessage,
  type LimitOverrides,
  type PlanLimits,
  type PlanTier,
  type PublishKind,
} from "./planLimits";
import { countActivePromoCodes, countPublished, countSponsorshipsThisMonth } from "./planUsage";

type Executor = Transaction<DB> | Kysely<DB>;

export type PlanBaseName = PlanTier;

/**
 * Maps a subscription_plans.name value (e.g. "Starter Plan", billed quarterly
 * or yearly, or a custom Business plan) to its base tier name.
 */
export function getPlanBaseName(planName: string): PlanBaseName {
  const lower = planName.toLowerCase();
  if (lower.includes("business")) return "Business";
  if (lower.includes("individual")) return "Individual";
  if (lower.includes("starter")) return "Starter";
  return "Free";
}

/**
 * The base tier of the teacher's active, unexpired plan, or "Free" when there is none.
 * Pass the owner's id (effectiveTeacherId) so team managers inherit the owner's plan.
 */
export async function getTeacherPlanBaseName(teacherId: number, trx?: Executor): Promise<PlanBaseName> {
  const queryBuilder = trx ?? db;
  const result = await queryBuilder
    .selectFrom("teacherSubscriptions")
    .innerJoin("subscriptionPlans", "subscriptionPlans.id", "teacherSubscriptions.planId")
    .select("subscriptionPlans.name")
    .where("teacherSubscriptions.teacherId", "=", teacherId)
    .where("teacherSubscriptions.status", "=", "active")
    .where("teacherSubscriptions.endDate", ">", new Date())
    .orderBy("teacherSubscriptions.createdAt", "desc")
    .limit(1)
    .executeTakeFirst();
  return getPlanBaseName(result?.name ?? "Free Plan");
}

export type TeacherLimits = {
  planBaseName: PlanBaseName;
  /** The plan's limits with the teacher's admin overrides applied. */
  limits: PlanLimits;
  overrides: LimitOverrides;
};

/** The teacher's admin-set overrides, or {} when none. */
export async function getTeacherLimitOverrides(teacherId: number, trx?: Executor): Promise<LimitOverrides> {
  const row = await (trx ?? db)
    .selectFrom("teacherLimitOverrides")
    .select("overrides")
    .where("teacherId", "=", teacherId)
    .executeTakeFirst();
  return parseLimitOverrides(row?.overrides);
}

/**
 * What this teacher may do: their plan's limits, with any admin override for
 * this teacher taking precedence, higher or lower than the plan.
 */
export async function getTeacherLimits(teacherId: number, trx?: Executor): Promise<TeacherLimits> {
  const planBaseName = await getTeacherPlanBaseName(teacherId, trx);
  const overrides = await getTeacherLimitOverrides(teacherId, trx);
  const limits = hasLimitOverrides(overrides) ? applyLimitOverrides(PLAN_LIMITS[planBaseName], overrides) : PLAN_LIMITS[planBaseName];
  return { planBaseName, limits, overrides };
}

export type PlanFeatureAccess = {
  allowed: boolean;
  planBaseName: PlanBaseName;
  /** null = unlimited. */
  limit?: number | null;
  used?: number;
  /** Why it is not allowed, ready to show. */
  message?: string;
};

export const SPONSORSHIP_PLAN_REQUIRED_MESSAGE = sponsorshipLimitMessage("Free", 0);

export type SponsorshipAccess = PlanFeatureAccess;

/** Sponsoring a student: Starter and above, up to the plan's (or the admin-set) monthly count. */
export async function getSponsorshipAccess(teacherId: number, trx?: Executor): Promise<SponsorshipAccess> {
  const { planBaseName, limits, overrides } = await getTeacherLimits(teacherId, trx);
  const limit = limits.sponsorshipsPerMonth;
  const custom = overrides.sponsorshipsPerMonth !== undefined;
  if (limit === 0) return { allowed: false, planBaseName, limit, used: 0, message: sponsorshipLimitMessage(planBaseName, 0, custom) };
  const used = limit === null ? 0 : await countSponsorshipsThisMonth(teacherId, trx ?? db);
  const allowed = isUnderLimit(used, limit);
  return { allowed, planBaseName, limit, used, message: allowed ? undefined : sponsorshipLimitMessage(planBaseName, limit ?? 0, custom) };
}

export const PROMO_CODE_PLAN_REQUIRED_MESSAGE = promoCodeLimitMessage("Free", 0);

/*
 * Promo codes: Starter and above. Creating or switching a code on also needs a
 * free slot under the plan's active-code count (pass needsSlot). Editing an
 * existing code and switching one off are open as long as the plan allows
 * codes at all, and codes a teacher made earlier keep working at checkout
 * until they end or are switched off, even past a lower cap.
 */
export async function getPromoCodeAccess(
  teacherId: number,
  trx?: Executor,
  options: { needsSlot?: boolean } = {}
): Promise<PlanFeatureAccess> {
  const { planBaseName, limits, overrides } = await getTeacherLimits(teacherId, trx);
  const limit = limits.activePromoCodes;
  const custom = overrides.activePromoCodes !== undefined;
  if (limit === 0) return { allowed: false, planBaseName, limit, used: 0, message: promoCodeLimitMessage(planBaseName, 0, custom) };
  const used = await countActivePromoCodes(teacherId, trx ?? db);
  const allowed = !options.needsSlot || isUnderLimit(used, limit);
  return { allowed, planBaseName, limit, used, message: allowed ? undefined : promoCodeLimitMessage(planBaseName, limit ?? 0, custom) };
}

/**
 * Whether one more item of this kind can be published (or sent for review).
 * Admin users are not capped. Returns a refusal message, or null when allowed.
 */
export async function publishLimitRefusal(
  teacherId: number,
  kind: PublishKind,
  role: string,
  trx?: Executor,
  adding = 1
): Promise<string | null> {
  if (role === "admin") return null;
  const { planBaseName, limits, overrides } = await getTeacherLimits(teacherId, trx);
  const limit = limits.publish[kind];
  if (limit === null) return null;
  const used = await countPublished(teacherId, kind, trx ?? db);
  return used + adding <= limit ? null : publishLimitMessage(planBaseName, kind, limit, overrides.publish?.[kind] !== undefined);
}

/** How many more items of this kind fit under the cap (Infinity when unlimited or admin). */
export async function publishRoomLeft(teacherId: number, kind: PublishKind, role: string, trx?: Executor): Promise<{ room: number; message: string | null }> {
  if (role === "admin") return { room: Infinity, message: null };
  const { planBaseName, limits, overrides } = await getTeacherLimits(teacherId, trx);
  const limit = limits.publish[kind];
  if (limit === null) return { room: Infinity, message: null };
  const used = await countPublished(teacherId, kind, trx ?? db);
  return { room: Math.max(0, limit - used), message: publishLimitMessage(planBaseName, kind, limit, overrides.publish?.[kind] !== undefined) };
}

export { EXPIRY_PLANS_REQUIRED_MESSAGE };

/** Selling access for a period, and extra price plans: Starter and above, unless an admin switched it for this teacher. */
export async function getExpiryPlansAccess(teacherId: number, trx?: Executor): Promise<PlanFeatureAccess> {
  const { planBaseName, limits, overrides } = await getTeacherLimits(teacherId, trx);
  const allowed = limits.expiryPlans;
  const message = overrides.expiryPlans === false ? EXPIRY_PLANS_OFF_MESSAGE : EXPIRY_PLANS_REQUIRED_MESSAGE;
  return { allowed, planBaseName, message: allowed ? undefined : message };
}

/**
 * Adding or changing a study note thumbnail: Individual and above. Admins, and
 * admins editing a teacher's note, are not limited. Removing one is always allowed.
 */
export async function noteThumbnailRefusal(
  teacherId: number,
  role: string,
  impersonatorAdminId: number | null | undefined,
  trx?: Executor
): Promise<string | null> {
  if (role === "admin" || impersonatorAdminId != null) return null;
  const { limits } = await getTeacherLimits(teacherId, trx);
  return limits.noteThumbnails ? null : NOTE_THUMBNAIL_REQUIRED_MESSAGE;
}