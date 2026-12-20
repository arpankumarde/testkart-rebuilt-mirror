import { sql, type Kysely, type Transaction } from "kysely";
import type { DB } from "./schema";
import { courseEffectivePrice, courseEffectivePriceSql } from "./coursePricing";
import { productEffectivePriceSql } from "./digitalProductPricing";
import {
  accessStateFromRow,
  addAccessMonths,
  MAX_ACCESS_PLANS,
  NO_ACCESS,
  sortAccessPlans,
  type AccessPlan,
  type AccessPlanKind,
  type AccessState,
  type ExtraPlanInput,
} from "./accessPlans";

/*
 * Server side of access plans (rules in helpers/accessPlans).
 *
 * Grants still insert enrollment rows with no expiry. applyOrderAccessPeriods
 * then stamps access_expires_at from the order's plan snapshot, once per order
 * (orders.access_applied_at), from ensureOrderCompletionSideEffects and
 * completeBundleEnrollment. Every gate reads activeAccessSql.
 */

type Executor = Kysely<DB> | Transaction<DB>;

const ITEM_TABLE: Record<AccessPlanKind, string> = {
  mock_test: "mock_tests",
  course: "courses",
  digital_product: "digital_products",
  course_bundle: "course_bundles",
};

const ACCESS_TABLE: Record<AccessPlanKind, { table: string; itemColumn: string; hasOrderId: boolean; createdColumn: string }> = {
  mock_test: { table: "mock_test_enrollments", itemColumn: "mock_test_id", hasOrderId: true, createdColumn: "enrolled_at" },
  course: { table: "course_enrollments", itemColumn: "course_id", hasOrderId: false, createdColumn: "enrolled_at" },
  digital_product: { table: "digital_product_purchases", itemColumn: "product_id", hasOrderId: true, createdColumn: "purchased_at" },
  course_bundle: { table: "bundle_enrollments", itemColumn: "bundle_id", hasOrderId: true, createdColumn: "enrolled_at" },
};

export class AccessPlanError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "AccessPlanError";
  }
}

/** True while an access_expires_at column allows access. Pass a qualified column, e.g. "mockTestEnrollments.accessExpiresAt". */
export const activeAccessSql = (column: string) =>
  sql<boolean>`(${sql.ref(column)} is null or ${sql.ref(column)} > now())`;

/*
 * Cart loaders join the chosen plan as "cartPlan":
 *   .leftJoin("accessPlans as cartPlan", "cartPlan.id", "cartItems.accessPlanId")
 * and select these in place of the item's own price columns. A cart row with
 * no plan (or whose plan was removed) prices as the main plan.
 */
const hasCartPlan = sql<boolean>`${sql.ref("cartPlan.id")} is not null`;
const cartPlanDiscount = sql<string | null>`case when ${sql.ref("cartPlan.discountPrice")} > 0 and ${sql.ref("cartPlan.discountPrice")} < ${sql.ref("cartPlan.price")} then ${sql.ref("cartPlan.discountPrice")} else null end`;
const cartPlanEffective = sql<string>`coalesce(${cartPlanDiscount}, ${sql.ref("cartPlan.price")})`;

export const cartTestPriceSql = sql<string | null>`case when ${hasCartPlan} then ${sql.ref("cartPlan.price")} else ${sql.ref("mockTests.price")} end`;
export const cartTestDiscountPriceSql = sql<string | null>`case when ${hasCartPlan} then ${cartPlanDiscount} else ${sql.ref("mockTests.discountPrice")} end`;
export const cartCourseListPriceSql = sql<string | null>`case when ${hasCartPlan} then ${sql.ref("cartPlan.price")} else ${sql.ref("courses.price")} end`;
export const cartCourseDiscountPriceSql = sql<string | null>`case when ${hasCartPlan} then ${cartPlanDiscount} else ${sql.ref("courses.discountPrice")} end`;
export const cartCourseEffectivePriceSql = sql<string | null>`case when ${hasCartPlan} then ${cartPlanEffective} else ${courseEffectivePriceSql} end`;
export const cartProductListPriceSql = sql<string | null>`case when ${hasCartPlan} then ${sql.ref("cartPlan.price")} else ${sql.ref("digitalProducts.price")} end`;
export const cartProductDiscountPriceSql = sql<string | null>`case when ${hasCartPlan} then ${cartPlanDiscount} else ${sql.ref("digitalProducts.discountPrice")} end`;
export const cartProductEffectivePriceSql = sql<string | null>`case when ${hasCartPlan} then ${cartPlanEffective} else ${productEffectivePriceSql} end`;
/** The access length a cart row buys (null = No expiry). */
export const cartAccessMonthsSql = sql<number | null>`case when ${hasCartPlan} then ${sql.ref("cartPlan.months")} else coalesce(${sql.ref("mockTests.accessMonths")}, ${sql.ref("courses.accessMonths")}, ${sql.ref("digitalProducts.accessMonths")}) end`;

/** The main plan from an item's own price columns. Bundles keep a selling price plus an optional list price. */
export function mainPlanFromItem(
  kind: AccessPlanKind,
  item: { price: string | number | null; discountPrice?: string | number | null; originalPrice?: string | number | null; accessMonths: number | null }
): AccessPlan {
  const price = Number(item.price ?? 0) || 0;
  if (kind === "course_bundle") {
    const original = Number(item.originalPrice ?? 0) || 0;
    return original > price
      ? { id: null, months: item.accessMonths, price: original, discountPrice: price }
      : { id: null, months: item.accessMonths, price, discountPrice: null };
  }
  const discount = item.discountPrice === null || item.discountPrice === undefined ? null : Number(item.discountPrice);
  return { id: null, months: item.accessMonths, price, discountPrice: discount };
}

type PlanRow = { id: number; contentId: number; months: number | null; price: string; discountPrice: string | null };

/** Extra plans per item id. */
export async function loadExtraPlans(executor: Executor, kind: AccessPlanKind, contentIds: number[]): Promise<Map<number, AccessPlan[]>> {
  const map = new Map<number, AccessPlan[]>();
  const ids = [...new Set(contentIds)];
  if (ids.length === 0) return map;
  const rows: PlanRow[] = await executor
    .selectFrom("accessPlans")
    .select(["id", "contentId", "months", "price", "discountPrice"])
    .where("contentType", "=", kind)
    .where("contentId", "in", ids)
    .orderBy("sortOrder")
    .orderBy("id")
    .execute();
  for (const row of rows) {
    const list = map.get(row.contentId) ?? [];
    list.push({ id: row.id, months: row.months, price: Number(row.price), discountPrice: row.discountPrice === null ? null : Number(row.discountPrice) });
    map.set(row.contentId, list);
  }
  return map;
}

/** Every plan of one item, shortest first. Empty for a free item. */
export async function loadItemPlans(executor: Executor, kind: AccessPlanKind, contentId: number): Promise<AccessPlan[]> {
  const { rows } = await sql<{ price: string | null; discountPrice: string | null; originalPrice: string | null; accessMonths: number | null }>`
    select price, ${kind === "course_bundle" ? sql`null` : sql`discount_price`} as discount_price,
           ${kind === "course_bundle" ? sql`original_price` : sql`null`} as original_price, access_months
    from ${sql.table(ITEM_TABLE[kind])} where id = ${contentId}
  `.execute(executor);
  const item = rows[0];
  if (!item) return [];
  const main = mainPlanFromItem(kind, item);
  if (main.price <= 0) return [];
  const extras = (await loadExtraPlans(executor, kind, [contentId])).get(contentId) ?? [];
  return sortAccessPlans([main, ...extras]);
}

/** Plans for a details page: the main plan from the item row the caller already loaded, plus extras. */
export async function plansForItem(
  executor: Executor,
  kind: AccessPlanKind,
  contentId: number,
  item: Parameters<typeof mainPlanFromItem>[1]
): Promise<AccessPlan[]> {
  const main = mainPlanFromItem(kind, item);
  if (main.price <= 0) return [];
  const extras = (await loadExtraPlans(executor, kind, [contentId])).get(contentId) ?? [];
  return sortAccessPlans([main, ...extras]);
}

/**
 * The plan a checkout line buys. planId null or undefined is the main plan. A
 * plan id that does not belong to this item is refused.
 */
export async function resolveAccessPlan(
  executor: Executor,
  kind: AccessPlanKind,
  contentId: number,
  planId: number | null | undefined
): Promise<{ planId: number | null; months: number | null; price: string | null; discountPrice: string | null }> {
  if (planId === null || planId === undefined) {
    const { rows } = await sql<{ accessMonths: number | null }>`
      select access_months from ${sql.table(ITEM_TABLE[kind])} where id = ${contentId}
    `.execute(executor);
    return { planId: null, months: rows[0]?.accessMonths ?? null, price: null, discountPrice: null };
  }
  const plan = await executor
    .selectFrom("accessPlans")
    .select(["id", "months", "price", "discountPrice"])
    .where("id", "=", planId)
    .where("contentType", "=", kind)
    .where("contentId", "=", contentId)
    .executeTakeFirst();
  if (!plan) throw new AccessPlanError("That access plan is no longer offered. Pick another plan.");
  return { planId: plan.id, months: plan.months, price: plan.price, discountPrice: plan.discountPrice };
}

/** A bundle's price and length on a plan: the bundle's own price for the main plan. */
export async function resolveBundlePlan(
  executor: Executor,
  bundle: { id: number; price: string | number; accessMonths: number | null },
  planId: number | null | undefined
): Promise<{ planId: number | null; months: number | null; price: number }> {
  if (planId === null || planId === undefined) {
    return { planId: null, months: bundle.accessMonths, price: Number(bundle.price) };
  }
  const plan = await resolveAccessPlan(executor, "course_bundle", bundle.id, planId);
  return {
    planId: plan.planId,
    months: plan.months,
    price: courseEffectivePrice(plan.price, plan.discountPrice),
  };
}

/** Replaces an item's plans: the main plan's length plus up to two extra plans. Keeps ids for lengths that stay. */
export async function saveAccessPlans(
  trx: Transaction<DB>,
  kind: AccessPlanKind,
  contentId: number,
  mainMonths: number | null,
  extras: ExtraPlanInput[]
): Promise<void> {
  if (extras.length > MAX_ACCESS_PLANS - 1) {
    throw new AccessPlanError(`An item can have up to ${MAX_ACCESS_PLANS} plans.`);
  }
  const lengths = [mainMonths, ...extras.map((p) => p.months)];
  if (new Set(lengths.map((m) => m ?? 0)).size !== lengths.length) {
    throw new AccessPlanError("Two plans have the same length. Give each plan its own length.");
  }
  for (const plan of extras) {
    if (plan.discountPrice !== null && plan.discountPrice >= plan.price) {
      throw new AccessPlanError("A plan's discounted price must be below its price.");
    }
  }

  await sql`update ${sql.table(ITEM_TABLE[kind])} set access_months = ${mainMonths} where id = ${contentId}`.execute(trx);

  const keep = extras.map((p) => p.months);
  await trx
    .deleteFrom("accessPlans")
    .where("contentType", "=", kind)
    .where("contentId", "=", contentId)
    .where(sql<boolean>`not (coalesce(months, 0) = any(${sql.val(keep.map((m) => m ?? 0))}::int[]))`)
    .execute();

  for (const [index, plan] of extras.entries()) {
    await sql`
      insert into access_plans (content_type, content_id, months, price, discount_price, sort_order)
      values (${kind}, ${contentId}, ${plan.months}, ${plan.price}, ${plan.discountPrice}, ${index})
      on conflict (content_type, content_id, months)
      do update set price = excluded.price, discount_price = excluded.discount_price,
                    sort_order = excluded.sort_order, updated_at = now()
    `.execute(trx);
  }
}

/** The plans a teacher's editor shows: the main plan's length and price, plus the extra plans. */
export async function loadPlansForEditor(
  executor: Executor,
  kind: AccessPlanKind,
  contentId: number
): Promise<{ mainMonths: number | null; mainPrice: number; extras: AccessPlan[] }> {
  const { rows } = await sql<{ price: string | null; discountPrice: string | null; originalPrice: string | null; accessMonths: number | null }>`
    select price, ${kind === "course_bundle" ? sql`null` : sql`discount_price`} as discount_price,
           ${kind === "course_bundle" ? sql`original_price` : sql`null`} as original_price, access_months
    from ${sql.table(ITEM_TABLE[kind])} where id = ${contentId}
  `.execute(executor);
  const item = rows[0];
  if (!item) throw new AccessPlanError("Not found", 404);
  const main = mainPlanFromItem(kind, item);
  const extras = (await loadExtraPlans(executor, kind, [contentId])).get(contentId) ?? [];
  return { mainMonths: item.accessMonths, mainPrice: courseEffectivePrice(main.price, main.discountPrice), extras };
}

/** A student's access to one item. Duplicate rows (bundles) merge: any No expiry row wins, else the latest end. */
export async function loadAccessState(
  executor: Executor,
  kind: AccessPlanKind,
  studentId: number,
  contentId: number
): Promise<AccessState> {
  const t = ACCESS_TABLE[kind];
  const { rows } = await sql<{ n: string; lifetime: boolean; latest: Date | null }>`
    select count(*) as n, bool_or(access_expires_at is null) as lifetime, max(access_expires_at) as latest
    from ${sql.table(t.table)}
    where student_id = ${studentId} and ${sql.ref(t.itemColumn)} = ${contentId}
  `.execute(executor);
  const row = rows[0];
  if (!row || Number(row.n) === 0) return NO_ACCESS;
  return accessStateFromRow({ accessExpiresAt: row.lifetime ? null : row.latest });
}

/** Access states for many items of one kind, keyed by item id. */
export async function loadAccessStates(
  executor: Executor,
  kind: AccessPlanKind,
  studentId: number,
  contentIds: number[]
): Promise<Map<number, AccessState>> {
  const map = new Map<number, AccessState>();
  const ids = [...new Set(contentIds)];
  if (ids.length === 0) return map;
  const t = ACCESS_TABLE[kind];
  const { rows } = await sql<{ itemId: number; lifetime: boolean; latest: Date | null }>`
    select ${sql.ref(t.itemColumn)} as item_id, bool_or(access_expires_at is null) as lifetime, max(access_expires_at) as latest
    from ${sql.table(t.table)}
    where student_id = ${studentId} and ${sql.ref(t.itemColumn)} in (${sql.join(ids)})
    group by 1
  `.execute(executor);
  for (const row of rows) map.set(row.itemId, accessStateFromRow({ accessExpiresAt: row.lifetime ? null : row.latest }));
  return map;
}

/** The refusal for buying something the student already has for good, or null when buying is fine (new or renewal). */
export function alreadyOwnedMessage(state: AccessState, noun: string): string | null {
  if (state.owned && state.lifetime) return `You already have this ${noun}.`;
  return null;
}

type AccessRow = { id: number; accessExpiresAt: Date | null; orderId: number | null; createdAt: Date | null };

async function loadRows(trx: Transaction<DB>, kind: AccessPlanKind, studentId: number, contentId: number): Promise<AccessRow[]> {
  const t = ACCESS_TABLE[kind];
  const { rows } = await sql<AccessRow>`
    select id, access_expires_at, ${t.hasOrderId ? sql`order_id` : sql`null::int`} as order_id, ${sql.ref(t.createdColumn)} as created_at
    from ${sql.table(t.table)}
    where student_id = ${studentId} and ${sql.ref(t.itemColumn)} = ${contentId}
  `.execute(trx);
  return rows;
}

async function setExpiry(trx: Transaction<DB>, kind: AccessPlanKind, ids: number[], expiresAt: Date | null): Promise<void> {
  if (ids.length === 0) return;
  await sql`update ${sql.table(ACCESS_TABLE[kind].table)} set access_expires_at = ${expiresAt} where id in (${sql.join(ids)})`.execute(trx);
}

/** Whether a row was granted by this order (as opposed to an earlier purchase). */
const grantedByOrder = (row: AccessRow, order: { id: number; createdAt: Date | null }) =>
  row.orderId !== null
    ? row.orderId === order.id
    : row.createdAt !== null && order.createdAt !== null && new Date(row.createdAt) >= new Date(order.createdAt);

/**
 * The end date this order gives one item, or undefined to leave the rows as
 * they are. months null makes access No expiry. Otherwise access runs from now,
 * or from the current end when it is a time-limited row still running (a
 * renewal); a row that was already No expiry before this order stays so.
 * floor: a bundle's end date its items get at least.
 */
function nextEnd(rows: AccessRow[], order: { id: number; createdAt: Date | null }, months: number | null, now: Date, floor?: Date | null): Date | null | undefined {
  if (rows.length === 0) return undefined;
  if (months === null && floor === undefined) return null;
  const earlier = rows.filter((r) => !grantedByOrder(r, order));
  if (earlier.some((r) => r.accessExpiresAt === null)) return undefined;
  const runningEnd = earlier.reduce<Date | null>((max, r) => {
    const end = r.accessExpiresAt ? new Date(r.accessExpiresAt) : null;
    return end && end > now && (!max || end > max) ? end : max;
  }, null);
  if (floor !== undefined) {
    if (floor === null) return null;
    return runningEnd && runningEnd > floor ? runningEnd : floor;
  }
  return addAccessMonths(runningEnd ?? now, months as number);
}

const planTarget = (item: { mockTestId: number | null; courseId: number | null; digitalProductId: number | null }): [AccessPlanKind, number] | null =>
  item.mockTestId !== null ? ["mock_test", item.mockTestId]
  : item.courseId !== null ? ["course", item.courseId]
  : item.digitalProductId !== null ? ["digital_product", item.digitalProductId]
  : null;

/**
 * Stamps access end dates for a completed order, once. Safe to call from every
 * completion path; later calls do nothing.
 */
export async function applyOrderAccessPeriods(trx: Transaction<DB>, orderId: number): Promise<void> {
  const order = await trx
    .selectFrom("orders")
    .select(["id", "userId", "status", "bundleId", "bundleAccessMonths", "accessAppliedAt", "createdAt"])
    .where("id", "=", orderId)
    .forUpdate()
    .executeTakeFirst();
  if (!order || order.status !== "completed" || order.accessAppliedAt !== null) return;

  const sponsorship = await trx
    .selectFrom("teacherSponsoredEnrollments")
    .select("studentId")
    .where("orderId", "=", orderId)
    .executeTakeFirst();
  const studentId = sponsorship ? sponsorship.studentId : order.userId;
  const now = new Date();

  if (studentId !== null) {
    const items = await trx
      .selectFrom("orderItems")
      .select(["mockTestId", "courseId", "digitalProductId", "bundleId", "accessMonths"])
      .where("orderId", "=", orderId)
      .execute();

    // An item two bundles of this order both contain gets the later of the two ends.
    const ends = new Map<string, { kind: AccessPlanKind; ids: number[]; end: Date | null }>();
    const propose = (kind: AccessPlanKind, contentId: number, rows: AccessRow[], end: Date | null | undefined) => {
      if (end === undefined) return;
      const key = `${kind}:${contentId}`;
      const known = ends.get(key);
      const later = known && (known.end === null || (end !== null && known.end > end)) ? known.end : end;
      ends.set(key, { kind, ids: rows.map((r) => r.id), end: later });
    };

    for (const item of items) {
      // Bought inside a bundle: the bundle's own dates apply, below.
      if (item.bundleId !== null) continue;
      const target = planTarget(item);
      if (!target) continue;
      const rows = await loadRows(trx, target[0], studentId, target[1]);
      propose(target[0], target[1], rows, nextEnd(rows, order, item.accessMonths, now));
    }

    const bundles = new Map<number, number | null>();
    for (const item of items) if (item.bundleId !== null) bundles.set(item.bundleId, item.accessMonths);
    if (order.bundleId !== null) bundles.set(order.bundleId, order.bundleAccessMonths);

    for (const [bundleId, months] of bundles) {
      const bundleRows = await loadRows(trx, "course_bundle", studentId, bundleId);
      const bundleEnd = nextEnd(bundleRows, order, months, now);
      if (bundleEnd === undefined) continue;
      propose("course_bundle", bundleId, bundleRows, bundleEnd);
      const bundleItems = await trx
        .selectFrom("courseBundleItems")
        .select(["mockTestId", "courseId", "digitalProductId"])
        .where("bundleId", "=", bundleId)
        .execute();
      for (const bi of bundleItems) {
        const target = planTarget(bi);
        if (!target) continue;
        const rows = await loadRows(trx, target[0], studentId, target[1]);
        propose(target[0], target[1], rows, nextEnd(rows, order, null, now, bundleEnd));
      }
    }

    for (const { kind, ids, end } of ends.values()) await setExpiry(trx, kind, ids, end);
  }

  await trx.updateTable("orders").set({ accessAppliedAt: now }).where("id", "=", orderId).execute();
}
