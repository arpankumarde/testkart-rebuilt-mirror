/*
 * What each teacher plan allows. Client-safe, so pages can show the same
 * numbers the server enforces. null = unlimited.
 *
 * Caps block new actions only: anything already live when a cap applies
 * (published items, active promo codes, expiry plans) stays as it is.
 *
 * An admin can override any limit for one teacher (teacher_limit_overrides);
 * an override replaces the plan's value, higher or lower.
 */

import { z } from "zod";

export type PlanTier = "Free" | "Starter" | "Individual" | "Business";

export const PLAN_TIERS: readonly PlanTier[] = ["Free", "Starter", "Individual", "Business"];

/** Test series include live tests; courses include live courses. */
export type PublishKind = "testSeries" | "course" | "studyNote" | "bundle";

export const PUBLISH_KINDS: readonly PublishKind[] = ["testSeries", "course", "studyNote", "bundle"];

export type PlanLimits = {
  publish: Record<PublishKind, number | null>;
  activePromoCodes: number | null;
  sponsorshipsPerMonth: number | null;
  aiQuestionsPerDay: number | null;
  expiryPlans: boolean;
  /** A cover image on study notes. Covers added on a higher plan stay after a downgrade. */
  noteThumbnails: boolean;
  /** Student email and phone numbers (leads) on the Enrollments page. */
  studentContacts: boolean;
  verifiedBadge: boolean;
  customDomain: boolean;
  brandedApp: boolean;
  support: string;
};

const publishCap = (n: number | null): Record<PublishKind, number | null> => ({
  testSeries: n,
  course: n,
  studyNote: n,
  bundle: n,
});

export const LEGACY_PLAN_LIMITS: Record<PlanTier, PlanLimits> = {
  Free: {
    publish: publishCap(10),
    activePromoCodes: 0,
    sponsorshipsPerMonth: null,
    aiQuestionsPerDay: 50,
    expiryPlans: false,
    noteThumbnails: false,
    studentContacts: false,
    verifiedBadge: false,
    customDomain: false,
    brandedApp: false,
    support: "Email",
  },
  Starter: {
    publish: publishCap(null),
    activePromoCodes: 3,
    sponsorshipsPerMonth: null,
    aiQuestionsPerDay: 300,
    expiryPlans: true,
    noteThumbnails: false,
    studentContacts: false,
    verifiedBadge: true,
    customDomain: false,
    brandedApp: false,
    support: "Email and WhatsApp",
  },
  Individual: {
    publish: publishCap(null),
    activePromoCodes: 10,
    sponsorshipsPerMonth: null,
    aiQuestionsPerDay: 1000,
    expiryPlans: true,
    noteThumbnails: true,
    studentContacts: true,
    verifiedBadge: true,
    customDomain: true,
    brandedApp: false,
    support: "Priority",
  },
  Business: {
    publish: publishCap(null),
    activePromoCodes: null,
    sponsorshipsPerMonth: null,
    aiQuestionsPerDay: null,
    expiryPlans: true,
    noteThumbnails: true,
    studentContacts: true,
    verifiedBadge: true,
    customDomain: true,
    brandedApp: true,
    support: "Dedicated",
  },
};

/** 2026 yearly catalogue. Legacy paid plans also have unlimited products; other entitlements are unchanged. */
export const PLAN_LIMITS: Record<PlanTier, PlanLimits> = {
  Free: { ...LEGACY_PLAN_LIMITS.Free, publish: publishCap(50), expiryPlans: true },
  Starter: { ...LEGACY_PLAN_LIMITS.Starter, publish: publishCap(null), activePromoCodes: null, studentContacts: true, support: "Priority" },
  Individual: LEGACY_PLAN_LIMITS.Individual,
  Business: { ...LEGACY_PLAN_LIMITS.Business, aiQuestionsPerDay: 1000 },
};

export const PUBLIC_PLAN_TIERS = ["Free", "Starter", "Business"] as const;
export const planLimitsFor = (tier: PlanTier, catalogVersion: number | undefined): PlanLimits =>
  tier === "Free" || catalogVersion === 2 ? PLAN_LIMITS[tier] : LEGACY_PLAN_LIMITS[tier];

export const PUBLISH_KIND_NOUNS: Record<PublishKind, { one: string; many: string }> = {
  testSeries: { one: "test series", many: "test series" },
  course: { one: "course", many: "courses" },
  studyNote: { one: "study note", many: "study notes" },
  bundle: { one: "bundle", many: "bundles" },
};

export const isUnderLimit = (used: number, limit: number | null): boolean => limit === null || used < limit;

const limitValue = z.number().int().min(0).max(1_000_000).nullable();

/** Per-teacher overrides. A key left out uses the plan's value; null means unlimited. */
export const limitOverridesSchema = z
  .object({
    publish: z
      .object({ testSeries: limitValue, course: limitValue, studyNote: limitValue, bundle: limitValue })
      .partial()
      .strict()
      .optional(),
    activePromoCodes: limitValue.optional(),
    sponsorshipsPerMonth: limitValue.optional(),
    aiQuestionsPerDay: limitValue.optional(),
    expiryPlans: z.boolean().optional(),
  })
  .strict();

export type LimitOverrides = z.infer<typeof limitOverridesSchema>;

/** Reads a stored overrides value, ignoring anything malformed rather than failing a check. */
export function parseLimitOverrides(value: unknown): LimitOverrides {
  const parsed = limitOverridesSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : {};
}

export function hasLimitOverrides(o: LimitOverrides): boolean {
  return (
    Object.keys(o.publish ?? {}).length > 0 ||
    o.activePromoCodes !== undefined ||
    o.sponsorshipsPerMonth !== undefined ||
    o.aiQuestionsPerDay !== undefined ||
    o.expiryPlans !== undefined
  );
}

export function applyLimitOverrides(base: PlanLimits, o: LimitOverrides): PlanLimits {
  const pick = <T,>(override: T | undefined, plan: T): T => (override === undefined ? plan : override);
  return {
    ...base,
    publish: {
      testSeries: pick(o.publish?.testSeries, base.publish.testSeries),
      course: pick(o.publish?.course, base.publish.course),
      studyNote: pick(o.publish?.studyNote, base.publish.studyNote),
      bundle: pick(o.publish?.bundle, base.publish.bundle),
    },
    activePromoCodes: pick(o.activePromoCodes, base.activePromoCodes),
    sponsorshipsPerMonth: pick(o.sponsorshipsPerMonth, base.sponsorshipsPerMonth),
    aiQuestionsPerDay: pick(o.aiQuestionsPerDay, base.aiQuestionsPerDay),
    expiryPlans: pick(o.expiryPlans, base.expiryPlans),
  };
}

/** The cheapest plan above this one that allows more of the thing capped, or null at the top. */
export function nextTierFor(tier: PlanTier, allowsMore: (limits: PlanLimits) => boolean): PlanTier | null {
  for (const candidate of PLAN_TIERS.slice(PLAN_TIERS.indexOf(tier) + 1).filter(t => t !== "Individual")) {
    if (allowsMore(PLAN_LIMITS[candidate])) return candidate;
  }
  return null;
}

const upgradeHint = (next: PlanTier | null) => (next ? ` Upgrade to ${next} to get more.` : "");

/* A limit set by an admin is not the plan's, so the message names the account and points to support. */
const CUSTOM_HINT = " Contact Testkart support to change it.";

export function publishLimitMessage(tier: PlanTier, kind: PublishKind, limit: number, custom = false): string {
  const noun = PUBLISH_KIND_NOUNS[kind];
  const items = `${limit} published ${limit === 1 ? noun.one : noun.many}`;
  if (custom) {
    return `Your account allows ${items}, and you are at that limit. Items in review count too.${CUSTOM_HINT}`;
  }
  const next = nextTierFor(tier, (l) => l.publish[kind] === null || (l.publish[kind] ?? 0) > limit);
  return `The ${tier} plan allows ${items}, and you are at that limit. Items in review count too.${upgradeHint(next)}`;
}

export function promoCodeLimitMessage(tier: PlanTier, limit: number, custom = false): string {
  if (custom) {
    return limit === 0
      ? `Promo codes are switched off for your account.${CUSTOM_HINT}`
      : `Your account allows ${limit} active promo codes, and you are at that limit. Turn one off to make room.${CUSTOM_HINT}`;
  }
  if (limit === 0) {
    return "Creating and turning on promo codes is available on the Starter plan and above. Upgrade your plan to use it.";
  }
  const next = nextTierFor(tier, (l) => l.activePromoCodes === null || l.activePromoCodes > limit);
  return `The ${tier} plan allows ${limit} active promo codes, and you are at that limit. Turn one off to make room.${upgradeHint(next)}`;
}

export function sponsorshipLimitMessage(tier: PlanTier, limit: number, custom = false): string {
  if (custom) {
    return limit === 0
      ? `Sponsoring students is switched off for your account.${CUSTOM_HINT}`
      : `Your account allows ${limit} sponsored enrollments a month, and you have used them all this month. The count resets on the 1st.${CUSTOM_HINT}`;
  }
  if (limit === 0) {
    return "Sponsorships are disabled for this account. Contact Testkart support.";
  }
  const next = nextTierFor(tier, (l) => l.sponsorshipsPerMonth === null || l.sponsorshipsPerMonth > limit);
  return `The ${tier} plan allows ${limit} sponsored enrollments a month, and you have used them all this month. The count resets on the 1st.${upgradeHint(next)}`;
}

export const EXPIRY_PLANS_REQUIRED_MESSAGE =
  "Selling access for a set period, and extra price plans, are not available on your current plan.";

export const EXPIRY_PLANS_OFF_MESSAGE = `Selling access for a set period, and extra price plans, are switched off for your account.${CUSTOM_HINT}`;

export const NOTE_THUMBNAIL_REQUIRED_MESSAGE =
  "Adding a thumbnail to study notes is available on Business or a qualifying legacy plan. Upgrade your plan to use it.";
  218