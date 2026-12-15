import { STORAGE_GB_BYTES, storageLimitBytesForPlan, storageProgress, type AssetStorageUsage } from "./assetStorageUsage";

describe("asset storage usage", () => {
  it("uses current limits and preserves legacy paid plans", () => {
    expect(storageLimitBytesForPlan("Free", 1)).toBe(25 * STORAGE_GB_BYTES);
    expect(storageLimitBytesForPlan("Free", 2)).toBe(25 * STORAGE_GB_BYTES);
    expect(storageLimitBytesForPlan("Starter", 2)).toBe(100 * STORAGE_GB_BYTES);
    expect(storageLimitBytesForPlan("Business", 2)).toBe(300 * STORAGE_GB_BYTES);
    expect(storageLimitBytesForPlan("Individual", 1)).toBeNull();
    expect(storageLimitBytesForPlan("Starter", 1)).toBeNull();
  });
  it("labels incomplete totals and never reports negative space", () => {
    const usage: AssetStorageUsage = {trackedBytes: 12 * STORAGE_GB_BYTES, unknownSizeCount: 2, fileCount: 6, limitBytes: 10 * STORAGE_GB_BYTES, planName: "Free", syncIncomplete: false};
    expect(storageProgress(usage)).toEqual({incomplete:true,reached:true,percent:100,remaining:0});
    expect(storageProgress({...usage,trackedBytes:5*STORAGE_GB_BYTES,unknownSizeCount:0})).toEqual({incomplete:false,reached:false,percent:50,remaining:5*STORAGE_GB_BYTES});
    expect(storageProgress({...usage,limitBytes:null})).toEqual({incomplete:true,reached:false,percent:null,remaining:null});
  });
});
