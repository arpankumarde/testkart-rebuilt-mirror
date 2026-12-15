import type { PlanTier } from "./planLimits";
import { YEARLY_CATALOGUE } from "./yearlyTeacherCatalogue";

export const STORAGE_GB_BYTES = 1024 ** 3;

/** Legacy paid subscribers did not have a storage allowance in the previous plan terms. */
export function storageLimitBytesForPlan(tier: PlanTier, catalogVersion?: number): number | null {
  if (tier !== "Free" && catalogVersion !== 2) return null;
  const plan = YEARLY_CATALOGUE.find(p => p.tier === tier);
  return plan ? plan.storageGb * STORAGE_GB_BYTES : null;
}

export type AssetStorageUsage = {
  trackedBytes: number;
  unknownSizeCount: number;
  fileCount: number;
  limitBytes: number | null;
  planName: PlanTier;
  syncIncomplete: boolean;
};

export function storageProgress(usage: AssetStorageUsage) {
  const incomplete = usage.unknownSizeCount > 0 || usage.syncIncomplete;
  const limit = usage.limitBytes;
  const reached = limit !== null && usage.trackedBytes >= limit;
  return {
    incomplete,
    reached,
    percent: limit === null ? null : Math.min(100, (usage.trackedBytes / limit) * 100),
    remaining: limit === null ? null : Math.max(0, limit - usage.trackedBytes),
  };
}
