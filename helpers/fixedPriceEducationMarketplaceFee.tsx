import { db } from "./db";
import type { Transaction, Kysely } from "kysely";
import type { DB } from "./schema";
import { getTeacherPlatformFee } from "./getTeacherPlatformFee";
import { getEducationFeeAgreementView } from "./educationFeeAgreementView";
import type { FixedPriceEducationKind } from "./fixedPriceEducationFeeScope";

/** Teacher-level agreement for verified ordinary education transactions. */
async function agreedEducationRate(teacherId: number, query: Transaction<DB> | Kysely<DB>): Promise<number> {
  const agreement = await getEducationFeeAgreementView(teacherId, query);
  return agreement?.applicableMarketplaceRate ?? await getTeacherPlatformFee(teacherId, query);
}

/** Regular test series must exist and have no association with a live test. */
export async function isOrdinaryTestSeries(testId: number, teacherId: number, query: Transaction<DB> | Kysely<DB> = db): Promise<boolean> {
  const row = await query.selectFrom("mockTests")
    .select("mockTests.id")
    .where("mockTests.id", "=", testId).where("mockTests.teacherId", "=", teacherId)
    .where(eb => eb.not(eb.exists(eb.selectFrom("liveTests").select("liveTests.id").whereRef("liveTests.mockTestId", "=", "mockTests.id"))))
    .executeTakeFirst();
  return !!row;
}

/** Apply the same teacher agreement only to a verified regular test series. */
export async function getOrdinaryTestSeriesMarketplaceFee(testId: number, teacherId: number, query: Transaction<DB> | Kysely<DB> = db): Promise<number> {
  return await isOrdinaryTestSeries(testId, teacherId, query) ? agreedEducationRate(teacherId, query) : getTeacherPlatformFee(teacherId, query);
}

/** Fixed-price tutoring appointments, not assessments. */
export function getLiveLessonMarketplaceFee(teacherId: number, query: Transaction<DB> | Kysely<DB> = db): Promise<number> {
  return agreedEducationRate(teacherId, query);
}

/** Bundles qualify only when the complete set consists of known ordinary catalogue items. */
export async function isOrdinaryEducationBundle(bundleId: number, teacherId: number, query: Transaction<DB> | Kysely<DB> = db): Promise<boolean> {
  const rows = await query.selectFrom("courseBundleItems as item")
    .innerJoin("courseBundles as bundle", "bundle.id", "item.bundleId")
    .leftJoin("courses as course", "course.id", "item.courseId")
    .leftJoin("digitalProducts as product", "product.id", "item.digitalProductId")
    .leftJoin("mockTests as test", "test.id", "item.mockTestId")
    .where("bundle.id", "=", bundleId).where("bundle.teacherId", "=", teacherId)
    .select(["item.itemType", "item.courseId", "item.digitalProductId", "item.mockTestId", "course.id as existingCourse", "product.id as existingProduct", "test.teacherId as testTeacher"])
    .execute();
  if (!rows.length) return false;
  for (const row of rows) {
    if (row.itemType === "course" && row.existingCourse != null && row.mockTestId == null && row.digitalProductId == null) continue;
    if (row.itemType === "digital_product" && row.existingProduct != null && row.mockTestId == null && row.courseId == null) continue;
    if (row.itemType === "test" && row.mockTestId != null && row.testTeacher != null && row.courseId == null && row.digitalProductId == null
      && await isOrdinaryTestSeries(row.mockTestId, row.testTeacher, query)) continue;
    return false;
  }
  return true;
}
export async function getOrdinaryEducationBundleMarketplaceFee(bundleId: number, teacherId: number, query: Transaction<DB> | Kysely<DB> = db): Promise<number> {
  return await isOrdinaryEducationBundle(bundleId, teacherId, query) ? agreedEducationRate(teacherId, query) : getTeacherPlatformFee(teacherId, query);
}

export async function getFixedPriceEducationMarketplaceFee(kind: FixedPriceEducationKind, teacherId: number, trx?: Transaction<DB> | Kysely<DB>): Promise<number> {
  if (kind !== "course" && kind !== "digital_product") throw new Error("Ineligible educational product type");
  const query = trx ?? db;
  return agreedEducationRate(teacherId, query);
}
export function createFixedPriceEducationFeeLookup(trx: Transaction<DB>) {
  const cache = new Map<number, Promise<number>>();
  return (kind: FixedPriceEducationKind, teacherId: number) => {
    if (!cache.has(teacherId)) cache.set(teacherId, getFixedPriceEducationMarketplaceFee(kind, teacherId, trx));
    return cache.get(teacherId)!;
  };
}