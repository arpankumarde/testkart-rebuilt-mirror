import { useSubscriptionUsageQuery } from "./useTeacherSubscription";
import { usePublishesWithoutReview } from "./usePublishesWithoutReview";
import { PLAN_LIMITS, nextTierFor, publishLimitMessage, type PublishKind } from "./planLimits";

export type PublishCap = {
  /** No room left: a new publish or submit for review would be refused. */
  reached: boolean;
  /** How many more items of this kind can go live or into review (Infinity when unlimited). */
  room: number;
  /** The server's refusal text, when there is a limit. */
  message: string | null;
  /** A higher plan raises this limit (false when an admin set it by hand). */
  canUpgrade: boolean;
};

const NO_CAP: PublishCap = { reached: false, room: Infinity, message: null, canUpgrade: false };

/**
 * The teacher's publish cap for one kind (plan or admin override), read ahead
 * of the click so submit buttons can be disabled at the cap. Admins have none.
 * The publish endpoints still enforce it (helpers/teacherPlanAccess).
 */
export function usePublishCap(kind: PublishKind): PublishCap {
  const exempt = usePublishesWithoutReview();
  const { data } = useSubscriptionUsageQuery({ refetchOnMount: "always", enabled: !exempt });
  if (exempt || !data) return NO_CAP;

  const limit = data.limits.publish[kind];
  if (limit === null) return NO_CAP;

  const room = Math.max(0, limit - data.usage.published[kind]);
  const custom = data.customLimits && limit !== (data.baseLimits ?? PLAN_LIMITS[data.planBaseName]).publish[kind];
  const canUpgrade =
    !custom && nextTierFor(data.planBaseName, (l) => l.publish[kind] === null || (l.publish[kind] ?? 0) > limit) !== null;
  return { reached: room === 0, room, message: publishLimitMessage(data.planBaseName, kind, limit, custom), canUpgrade };
}