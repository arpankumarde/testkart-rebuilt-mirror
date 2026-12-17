import { sql, type RawBuilder, type SqlBool } from "kysely";
import { db } from "./db";
import { NOT_CAPTURED, type AdminOrderFilters, type AdminOrderSort } from "./adminOrderFilters";
import {
  CASHFREE_PAYMENT_METHODS,
  orderPlatform,
  PAYMENT_MODE_GROUP_CODES,
  type OrderClientDeviceType,
  type OrderClientSource,
} from "./orderAttribution";
import { paymentFailureReason } from "./paymentFailureReason";
import { orderDiscountBreakdown } from "./orderDiscountMethod";
import { formatClassLength } from "./livePricing";
import type { AdminOrderRow } from "../endpoints/admin/orders/search_POST.schema";
import type { PurchasedItemDetail } from "../endpoints/admin/orders_GET.schema";

/*
 * Server side of the admin Transactions page. orderWhere() turns the page's
 * filters into one SQL condition over the orders table, and search, summary
 * and export all use it, so the three never disagree about which orders match.
 * Conditions are raw SQL against snake_case columns with every value bound as
 * a parameter; the CamelCasePlugin only rewrites builder identifiers.
 */

const ALL_MODE_CODES = Object.values(PAYMENT_MODE_GROUP_CODES).flat();

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function anyOf(conditions: RawBuilder<SqlBool>[]): RawBuilder<SqlBool> {
  if (conditions.length === 0) return sql<SqlBool>`false`;
  return sql<SqlBool>`(${sql.join(conditions, sql` or `)})`;
}

/** column IN (values) for the captured ones, plus IS NULL when NOT_CAPTURED is picked. */
function facetCondition(column: string, values: string[]): RawBuilder<SqlBool> {
  const ref = sql.raw(`orders.${column}`);
  const known = values.filter((value) => value !== NOT_CAPTURED);
  const parts: RawBuilder<SqlBool>[] = [];
  if (known.length > 0) parts.push(sql<SqlBool>`${ref} in (${sql.join(known)})`);
  if (values.includes(NOT_CAPTURED)) parts.push(sql<SqlBool>`${ref} is null`);
  return anyOf(parts);
}

const PLATFORM_CONDITIONS: Record<string, RawBuilder<SqlBool>> = {
  android_app: sql<SqlBool>`orders.client_source = 'android_app'`,
  ios_app: sql<SqlBool>`orders.client_source = 'ios_app'`,
  mobile_web: sql<SqlBool>`(orders.client_source = 'web' and orders.client_device_type = 'mobile')`,
  desktop_web: sql<SqlBool>`(orders.client_source = 'web' and orders.client_device_type = 'desktop')`,
  tablet_web: sql<SqlBool>`(orders.client_source = 'web' and orders.client_device_type = 'tablet')`,
  unknown: sql<SqlBool>`(orders.client_source is null or orders.client_source not in ('web', 'android_app', 'ios_app')
    or (orders.client_source = 'web' and coalesce(orders.client_device_type, 'unknown') not in ('mobile', 'desktop', 'tablet')))`,
};

/** The platform as a SQL expression, matching helpers/orderAttribution orderPlatform(). */
export const PLATFORM_EXPR = sql<string>`case
  when orders.client_source in ('android_app', 'ios_app') then orders.client_source
  when orders.client_source = 'web' and orders.client_device_type in ('mobile', 'desktop', 'tablet')
    then orders.client_device_type || '_web'
  else 'unknown' end`;

/** Where the order was sold, matching ORDER_SITES. */
export const SITE_EXPR = sql<string>`case when orders.store_id is null then 'testkart' else 'teachapp' end`;

function paymentModeCondition(group: string): RawBuilder<SqlBool> {
  if (group === "unknown") return sql<SqlBool>`orders.payment_mode is null`;
  if (group === "other") {
    return sql<SqlBool>`(orders.payment_mode is not null and orders.payment_mode not in (${sql.join(ALL_MODE_CODES)}))`;
  }
  const codes = PAYMENT_MODE_GROUP_CODES[group as keyof typeof PAYMENT_MODE_GROUP_CODES] ?? [];
  return sql<SqlBool>`orders.payment_mode in (${sql.join(codes)})`;
}

export const PAYMENT_MODE_GROUP_EXPR = sql<string>`case
  when orders.payment_mode is null then 'unknown'
  ${sql.join(
    Object.entries(PAYMENT_MODE_GROUP_CODES).map(
      ([group, codes]) => sql`when orders.payment_mode in (${sql.join(codes)}) then ${sql.lit(group)}`
    ),
    sql` `
  )}
  else 'other' end`;

const LIVE_TEST_TXN = sql<SqlBool>`coalesce(orders.payment_transaction_id, '') like 'live-test-%'`;

export const CASHFREE_ORDER = sql<SqlBool>`coalesce(orders.payment_method, '') in (${sql.join([...CASHFREE_PAYMENT_METHODS])})`;

function hasItem(column: string): RawBuilder<SqlBool> {
  return sql<SqlBool>`exists (select 1 from order_items oi where oi.order_id = orders.id and ${sql.raw(`oi.${column}`)} is not null)`;
}

/** A 1:1 order: a single class or trial (order item), or an autopay package cycle (no order items). */
export const LIVE_CLASS_ORDER = sql<SqlBool>`(exists (select 1 from order_items oi where oi.order_id = orders.id
    and (oi.mentorship_teacher_id is not null or oi.mentorship_booking_id is not null or oi.group_lesson_id is not null))
  or exists (select 1 from live_package_cycles lpc where lpc.order_id = orders.id))`;

export const SPONSORED_ORDER = sql<SqlBool>`exists (select 1 from teacher_sponsored_enrollments tse where tse.order_id = orders.id)`;
const sponsorProduct = (kind: string) => sql<SqlBool>`exists (select 1 from teacher_sponsored_enrollments tse where tse.order_id = orders.id and tse.content_type = ${kind})`;

const PRODUCT_CONDITIONS: Record<string, RawBuilder<SqlBool>> = {
  live_test: LIVE_TEST_TXN,
  test: sql<SqlBool>`((${hasItem("mock_test_id")} and not ${LIVE_TEST_TXN} and orders.bundle_id is null) or ${sponsorProduct("test")})`,
  course: sql<SqlBool>`((${hasItem("course_id")} and orders.bundle_id is null) or ${sponsorProduct("course")})`,
  notes: sql<SqlBool>`((${hasItem("digital_product_id")} and orders.bundle_id is null) or ${sponsorProduct("product")})`,
  bundle: sql<SqlBool>`(orders.bundle_id is not null or ${sponsorProduct("bundle")})`,
  live_class: LIVE_CLASS_ORDER,
  live_course: hasItem("live_course_id"),
};

/** The teacher an order is credited to: its first item's teacher, else the bundle's, else the 1:1 package's. */
export const TEACHER_ID_EXPR = sql<number | null>`coalesce(
  (select tse.teacher_id from teacher_sponsored_enrollments tse where tse.order_id = orders.id order by tse.id limit 1),
  (select coalesce(mt.teacher_id, c.teacher_id, dp.teacher_id, lc.teacher_id, oi.mentorship_teacher_id)
     from order_items oi
     left join mock_tests mt on mt.id = oi.mock_test_id
     left join courses c on c.id = oi.course_id
     left join digital_products dp on dp.id = oi.digital_product_id
     left join live_courses lc on lc.id = oi.live_course_id
    where oi.order_id = orders.id
      and coalesce(mt.teacher_id, c.teacher_id, dp.teacher_id, lc.teacher_id, oi.mentorship_teacher_id) is not null
    order by oi.id limit 1),
  (select cb.teacher_id from course_bundles cb where cb.id = orders.bundle_id),
  (select lp.teacher_id from live_package_cycles lpc join live_packages lp on lp.id = lpc.package_id
    where lpc.order_id = orders.id limit 1))`;

export function orderWhere(f: AdminOrderFilters): RawBuilder<SqlBool> {
  const conditions: RawBuilder<SqlBool>[] = [];

  const search = f.search?.trim();
  if (search) {
    const like = `%${escapeLike(search)}%`;
    const idMatch = search.match(/^#?(\d{1,9})$/);
    const people = (alias: string) =>
      sql`(${sql.raw(alias)}.display_name ilike ${like} or ${sql.raw(alias)}.email ilike ${like} or ${sql.raw(alias)}.mobile_number ilike ${like})`;
    const parts: RawBuilder<SqlBool>[] = [
      sql<SqlBool>`orders.payment_transaction_id ilike ${like}`,
      sql<SqlBool>`orders.client_ip ilike ${like}`,
      sql<SqlBool>`exists (select 1 from students u where u.id = orders.user_id and ${people("u")})`,
      sql<SqlBool>`exists (select 1 from teacher_sponsored_enrollments tse join students su on su.id = tse.student_id
        where tse.order_id = orders.id and ${people("su")})`,
      sql<SqlBool>`exists (select 1 from teacher_sponsored_enrollments tse join teachers st on st.id = tse.teacher_id where tse.order_id = orders.id and ${people("st")})`,
      sql<SqlBool>`exists (select 1 from promo_codes pc where pc.id = orders.promo_code_id and pc.code ilike ${like})`,
    ];
    if (idMatch) parts.push(sql<SqlBool>`orders.id = ${Number(idMatch[1])}`);
    conditions.push(anyOf(parts));
  }

  if (f.transactionKinds?.length === 1) conditions.push(f.transactionKinds[0] === "sponsored" ? SPONSORED_ORDER : sql<SqlBool>`not ${SPONSORED_ORDER}`);
  if (f.statuses?.length) conditions.push(sql<SqlBool>`orders.status::text in (${sql.join(f.statuses)})`);
  if (f.stalePending) {
    conditions.push(sql<SqlBool>`(orders.status = 'pending' and orders.created_at < now() - interval '1 hour')`);
  }

  if (f.createdFrom) conditions.push(sql<SqlBool>`orders.created_at >= ${f.createdFrom}`);
  if (f.createdTo) conditions.push(sql<SqlBool>`orders.created_at < ${f.createdTo}`);
  if (f.paidFrom) conditions.push(sql<SqlBool>`orders.paid_at >= ${f.paidFrom}`);
  if (f.paidTo) conditions.push(sql<SqlBool>`orders.paid_at < ${f.paidTo}`);

  if (f.sites?.length) conditions.push(sql<SqlBool>`${SITE_EXPR} in (${sql.join(f.sites)})`);
  if (f.platforms?.length) conditions.push(anyOf(f.platforms.map((p) => PLATFORM_CONDITIONS[p])));
  if (f.osNames?.length) conditions.push(facetCondition("client_os_name", f.osNames));
  if (f.browsers?.length) conditions.push(facetCondition("client_browser_name", f.browsers));
  if (f.brands?.length) conditions.push(facetCondition("client_device_brand", f.brands));
  if (f.deviceTypes?.length) {
    conditions.push(sql<SqlBool>`coalesce(orders.client_device_type, 'unknown') in (${sql.join(f.deviceTypes)})`);
  }

  if (f.paymentMethods?.length) conditions.push(facetCondition("payment_method", f.paymentMethods));
  if (f.paymentModes?.length) conditions.push(anyOf(f.paymentModes.map(paymentModeCondition)));
  if (f.gateways?.length) {
    conditions.push(
      anyOf(
        f.gateways.map((g) => {
          if (g === "payu") return sql<SqlBool>`orders.payment_method = 'payu'`;
          if (g === "cashfree") return CASHFREE_ORDER;
          return sql<SqlBool>`(orders.payment_method is distinct from 'payu' and not ${CASHFREE_ORDER})`;
        })
      )
    );
  }

  if (f.productTypes?.length) conditions.push(anyOf(f.productTypes.map((t) => PRODUCT_CONDITIONS[t])));

  if (f.teacherIds?.length) {
    const ids = sql.join(f.teacherIds);
    conditions.push(
      anyOf([
        sql<SqlBool>`exists (select 1 from teacher_sponsored_enrollments tse where tse.order_id = orders.id and tse.teacher_id in (${ids}))`,
        sql<SqlBool>`exists (select 1 from order_items oi
          left join mock_tests mt on mt.id = oi.mock_test_id
          left join courses c on c.id = oi.course_id
          left join digital_products dp on dp.id = oi.digital_product_id
          left join live_courses lc on lc.id = oi.live_course_id
          where oi.order_id = orders.id
            and coalesce(mt.teacher_id, c.teacher_id, dp.teacher_id, lc.teacher_id, oi.mentorship_teacher_id) in (${ids}))`,
        sql<SqlBool>`exists (select 1 from course_bundles cb where cb.id = orders.bundle_id and cb.teacher_id in (${ids}))`,
        sql<SqlBool>`exists (select 1 from live_package_cycles lpc join live_packages lp on lp.id = lpc.package_id
          where lpc.order_id = orders.id and lp.teacher_id in (${ids}))`,
      ])
    );
  }

  if (f.promoCodes?.length) {
    const codes = f.promoCodes.map((code) => code.toLowerCase());
    conditions.push(
      sql<SqlBool>`(lower(orders.promo_code_snapshot) in (${sql.join(codes)}) or exists (select 1 from promo_codes pc where pc.id = orders.promo_code_id and lower(pc.code) in (${sql.join(codes)})))`
    );
  }

  // Same rule as orderDiscountBreakdown: a promo code wins, then Tcoins, else none.
  if (f.discount === "promo_code") conditions.push(sql<SqlBool>`orders.promo_code_id is not null`);
  if (f.discount === "tcoins") conditions.push(sql<SqlBool>`(orders.promo_code_id is null and orders.tcoins_redeemed > 0)`);
  if (f.discount === "none") conditions.push(sql<SqlBool>`(orders.promo_code_id is null and orders.tcoins_redeemed = 0)`);
  if (f.amountMin !== undefined) conditions.push(sql<SqlBool>`orders.total_amount >= ${f.amountMin}`);
  if (f.amountMax !== undefined) conditions.push(sql<SqlBool>`orders.total_amount <= ${f.amountMax}`);

  if (conditions.length === 0) return sql<SqlBool>`true`;
  return sql<SqlBool>`(${sql.join(conditions, sql` and `)})`;
}

export function orderSortSql(sort: AdminOrderSort): RawBuilder<unknown> {
  const dir = sql.raw(sort.direction === "asc" ? "asc" : "desc");
  switch (sort.column) {
    case "id":
      return sql`orders.id ${dir}`;
    case "paidAt":
      return sql`orders.paid_at ${dir} nulls last, orders.id ${dir}`;
    case "student":
      return sql`case when ${SPONSORED_ORDER} then (select su.display_name from teacher_sponsored_enrollments tse left join students su on su.id = tse.student_id where tse.order_id = orders.id order by tse.id limit 1) else students.display_name end ${dir} nulls last, orders.id desc`;
    case "amount":
      return sql`orders.total_amount ${dir}, orders.id desc`;
    case "status":
      return sql`orders.status::text ${dir}, orders.id desc`;
    case "date":
    default:
      return sql`orders.created_at ${dir} nulls last, orders.id ${dir}`;
  }
}

/** Order ids matching the filters, in display order. limit undefined returns all of them. */
export async function findOrderIds(
  filters: AdminOrderFilters,
  sort: AdminOrderSort,
  limit?: number,
  offset = 0
): Promise<number[]> {
  let query = db
    .selectFrom("orders")
    .leftJoin("students", "students.id", "orders.userId")
    .select("orders.id")
    .where(orderWhere(filters))
    .orderBy(orderSortSql(sort));
  if (limit !== undefined) query = query.limit(limit).offset(offset);
  const rows = await query.execute();
  return rows.map((row) => row.id);
}

export async function countOrders(filters: AdminOrderFilters): Promise<number> {
  const row = await db
    .selectFrom("orders")
    .select(sql<string>`count(*)`.as("count"))
    .where(orderWhere(filters))
    .executeTakeFirst();
  return Number(row?.count ?? 0);
}

/**
 * Orders that Reconcile all pending would touch: pending PayU-era ones, and unpaid ones with no PayU
 * reason yet. Cashfree orders settle through their webhook and the pending-order sweep instead.
 */
export async function countReconcilable(): Promise<number> {
  const row = await db
    .selectFrom("orders")
    .select(sql<string>`count(*)`.as("count"))
    .where(
      sql<SqlBool>`orders.payment_transaction_id is not null and not ${CASHFREE_ORDER} and (orders.status = 'pending'
        or (orders.status in ('failed', 'cancelled') and orders.payment_error_code is null
          and orders.payment_error_message is null and orders.payment_bank_message is null
          and orders.payment_gateway_status is null))`
    )
    .executeTakeFirst();
  return Number(row?.count ?? 0);
}

const num = (value: unknown): number => {
  const parsed = typeof value === "number" ? value : parseFloat(String(value ?? 0));
  return Number.isFinite(parsed) ? parsed : 0;
};

const CHUNK = 1000;

/** Full rows for the given order ids, returned in the same order. */
export async function loadOrderRows(ids: number[]): Promise<AdminOrderRow[]> {
  if (ids.length === 0) return [];
  if (ids.length > CHUNK) {
    const parts: AdminOrderRow[] = [];
    for (let i = 0; i < ids.length; i += CHUNK) parts.push(...(await loadOrderRows(ids.slice(i, i + CHUNK))));
    return parts;
  }

  const [orders, items, sponsored, packageCycles] = await Promise.all([
    db
      .selectFrom("orders")
      .leftJoin("students", "students.id", "orders.userId")
      .leftJoin("promoCodes", "promoCodes.id", "orders.promoCodeId")
      .leftJoin("courseBundles", "courseBundles.id", "orders.bundleId")
      .leftJoin("stores", "stores.id", "orders.storeId")
      .leftJoin("teachers as storeTeacher", "storeTeacher.id", "stores.teacherId")
      .select([
        "orders.id",
        "orders.userId",
        "orders.bundleId",
        "orders.createdAt",
        "orders.paidAt",
        "orders.totalAmount",
        "orders.discountAmount",
        "orders.tcoinsRedeemed",
        "orders.status",
        "orders.paymentMethod",
        "orders.paymentMode",
        "orders.paymentTransactionId",
        "orders.invoiceNumber",
        "orders.paymentErrorCode",
        "orders.paymentErrorMessage",
        "orders.paymentBankMessage",
        "orders.paymentGatewayStatus",
        "orders.promoCodeId",
        "orders.promoCodeSnapshot",
        "orders.promoAutoApplied",
        "orders.refundedAt",
        "orders.refundReason",
        "orders.clientSource",
        "orders.clientDeviceType",
        "orders.clientOsName",
        "orders.clientOsVersion",
        "orders.clientBrowserName",
        "orders.clientBrowserVersion",
        "orders.clientDeviceBrand",
        "orders.clientDeviceModel",
        "orders.clientAppVersion",
        "orders.clientScreen",
        "orders.clientReferrer",
        "orders.clientUserAgent",
        "orders.clientIp",
        "stores.handle as storeHandle",
        "storeTeacher.academyName as storeAcademyName",
        "storeTeacher.displayName as storeTeacherName",
        "promoCodes.code as promoCode",
        "courseBundles.title as bundleTitle",
        "courseBundles.slug as bundleSlug",
        "courseBundles.teacherId as bundleTeacherId",
        "students.displayName as studentName",
        "students.email as studentEmail",
        "students.mobileNumber as studentPhone",
      ])
      .where("orders.id", "in", ids)
      .execute(),
    db
      .selectFrom("orderItems")
      .leftJoin("mockTests", "mockTests.id", "orderItems.mockTestId")
      .leftJoin("courses", "courses.id", "orderItems.courseId")
      .leftJoin("digitalProducts", "digitalProducts.id", "orderItems.digitalProductId")
      .leftJoin("liveCourses", "liveCourses.id", "orderItems.liveCourseId")
      .select([
        "orderItems.id",
        "orderItems.orderId",
        "mockTests.title as testTitle",
        "mockTests.slug as testSlug",
        "mockTests.teacherId as testTeacherId",
        "courses.title as courseTitle",
        "courses.slug as courseSlug",
        "courses.teacherId as courseTeacherId",
        "digitalProducts.title as productTitle",
        "digitalProducts.slug as productSlug",
        "digitalProducts.teacherId as productTeacherId",
        "liveCourses.id as liveCourseId",
        "liveCourses.title as liveCourseTitle",
        "liveCourses.teacherId as liveCourseTeacherId",
        "orderItems.mentorshipTeacherId",
        "orderItems.mentorshipBookingId",
        "orderItems.mentorshipDurationMinutes",
        "orderItems.groupLessonId",
      ])
      .where("orderItems.orderId", "in", ids)
      .orderBy("orderItems.id")
      .execute(),
    db
      .selectFrom("teacherSponsoredEnrollments")
      .leftJoin("students", "students.id", "teacherSponsoredEnrollments.studentId")
      .leftJoin("mockTests", "mockTests.id", "teacherSponsoredEnrollments.mockTestId")
      .leftJoin("courses", "courses.id", "teacherSponsoredEnrollments.courseId")
      .leftJoin("digitalProducts", "digitalProducts.id", "teacherSponsoredEnrollments.digitalProductId")
      .leftJoin("courseBundles", "courseBundles.id", "teacherSponsoredEnrollments.bundleId")
      .select([
        "teacherSponsoredEnrollments.orderId",
        "teacherSponsoredEnrollments.teacherId",
        "teacherSponsoredEnrollments.testPrice",
        "teacherSponsoredEnrollments.commissionAmount",
        "teacherSponsoredEnrollments.platformFeePercentage",
        "teacherSponsoredEnrollments.paymentMethod",
        "teacherSponsoredEnrollments.contentType",
        "mockTests.title as testTitle", "mockTests.slug as testSlug",
        "courses.title as courseTitle", "courses.slug as courseSlug",
        "digitalProducts.title as productTitle", "digitalProducts.slug as productSlug",
        "courseBundles.title as bundleTitle", "courseBundles.slug as bundleSlug",
        "students.displayName as studentName",
        "students.email as studentEmail",
        "students.mobileNumber as studentPhone",
        "students.id as studentId",
      ])
      .where("teacherSponsoredEnrollments.orderId", "in", ids)
      .execute(),
    db
      .selectFrom("livePackageCycles")
      .innerJoin("livePackages", "livePackages.id", "livePackageCycles.packageId")
      .select([
        "livePackageCycles.orderId",
        "livePackageCycles.cycleNumber",
        "livePackageCycles.classCount",
        "livePackages.classMinutes",
        "livePackages.teacherId",
      ])
      .where("livePackageCycles.orderId", "in", ids)
      .execute(),
  ]);

  // Live test orders carry the underlying mock test as their item; the product is the live test.
  const liveTestByOrder = new Map<number, number>();
  for (const order of orders) {
    const match = order.paymentTransactionId?.match(/^live-test-(\d+)-/);
    if (match) liveTestByOrder.set(order.id, Number(match[1]));
  }
  const liveTestIds = [...new Set(liveTestByOrder.values())];
  const liveTests = liveTestIds.length
    ? await db
        .selectFrom("liveTests")
        .innerJoin("mockTests", "mockTests.id", "liveTests.mockTestId")
        .select(["liveTests.id", "liveTests.title", "mockTests.slug", "mockTests.teacherId"])
        .where("liveTests.id", "in", liveTestIds)
        .execute()
    : [];
  const liveTestById = new Map(liveTests.map((lt) => [lt.id, lt]));

  const details = new Map<number, PurchasedItemDetail[]>();
  const teacherByOrder = new Map<number, number>();
  const push = (orderId: number, detail: PurchasedItemDetail, teacherId: number | null) => {
    const list = details.get(orderId) ?? [];
    list.push(detail);
    details.set(orderId, list);
    if (teacherId && !teacherByOrder.has(orderId)) teacherByOrder.set(orderId, teacherId);
  };

  for (const [orderId, liveTestId] of liveTestByOrder) {
    const liveTest = liveTestById.get(liveTestId);
    if (liveTest) push(orderId, { title: liveTest.title, type: "live_test", url: `/live-test/${liveTest.slug}` }, liveTest.teacherId);
  }
  for (const item of items) {
    if (item.testTitle && !liveTestByOrder.has(item.orderId)) {
      push(item.orderId, { title: item.testTitle, type: "test", url: `/mock-test/${item.testSlug}` }, item.testTeacherId);
    }
    if (item.courseTitle) {
      push(item.orderId, { title: item.courseTitle, type: "course", url: `/course/${item.courseSlug}` }, item.courseTeacherId);
    }
    if (item.productTitle) {
      push(item.orderId, { title: item.productTitle, type: "product", url: `/study-notes/${item.productSlug}` }, item.productTeacherId);
    }
    if (item.liveCourseId && item.liveCourseTitle) {
      push(
        item.orderId,
        { title: item.liveCourseTitle, type: "live_course", url: `/admin/live-courses/${item.liveCourseId}` },
        item.liveCourseTeacherId
      );
    }
    if (item.mentorshipTeacherId || item.mentorshipBookingId || item.groupLessonId) {
      const minutes = item.mentorshipDurationMinutes;
      push(
        item.orderId,
        { title: minutes ? `1:1 live class, ${formatClassLength(minutes).toLowerCase()}` : "1:1 live class", type: "live_class", url: "/admin/live-lessons" },
        item.mentorshipTeacherId
      );
    }
    const teacherId =
      item.testTeacherId ?? item.courseTeacherId ?? item.productTeacherId ?? item.liveCourseTeacherId ?? item.mentorshipTeacherId;
    if (teacherId && !teacherByOrder.has(item.orderId)) teacherByOrder.set(item.orderId, teacherId);
  }
  for (const cycle of packageCycles) {
    if (cycle.orderId === null) continue;
    const length = formatClassLength(cycle.classMinutes).toLowerCase();
    push(
      cycle.orderId,
      {
        title: `1:1 package, ${cycle.classCount} classes, ${length}${cycle.cycleNumber > 1 ? ` (renewal ${cycle.cycleNumber})` : ""}`,
        type: "live_class",
        url: "/admin/live-lessons",
      },
      cycle.teacherId
    );
  }
  for (const order of orders) {
    if (order.bundleTeacherId && !teacherByOrder.has(order.id)) teacherByOrder.set(order.id, order.bundleTeacherId);
  }

  // Older online sponsorship attempts may have no order items yet. The
  // sponsorship record still identifies the actual product and sponsor.
  for (const sp of sponsored) {
    if (sp.orderId === null) continue;
    if (sp.teacherId) teacherByOrder.set(sp.orderId, sp.teacherId);
    if (details.get(sp.orderId)?.length) continue;
    if (sp.testTitle && sp.testSlug) push(sp.orderId, { title: sp.testTitle, type: "test", url: `/mock-test/${sp.testSlug}` }, sp.teacherId);
    else if (sp.courseTitle && sp.courseSlug) push(sp.orderId, { title: sp.courseTitle, type: "course", url: `/course/${sp.courseSlug}` }, sp.teacherId);
    else if (sp.productTitle && sp.productSlug) push(sp.orderId, { title: sp.productTitle, type: "product", url: `/study-notes/${sp.productSlug}` }, sp.teacherId);
    else if (sp.bundleTitle && sp.bundleSlug) push(sp.orderId, { title: sp.bundleTitle, type: "bundle", url: `/bundles/${sp.bundleSlug}` }, sp.teacherId);
  }
  const teacherIds = [...new Set(teacherByOrder.values())];
  const teachers = teacherIds.length
    ? await db.selectFrom("teachers").select(["id", "displayName"]).where("id", "in", teacherIds).execute()
    : [];
  const teacherName = new Map(teachers.map((t) => [t.id, t.displayName]));
  const sponsoredByOrder = new Map(sponsored.filter((s) => s.orderId !== null).map((s) => [s.orderId as number, s]));

  const byId = new Map<number, AdminOrderRow>();
  for (const o of orders) {
    let purchasedItemDetails = details.get(o.id) ?? [];
    if (purchasedItemDetails.length === 0 && o.bundleTitle && o.bundleSlug) {
      purchasedItemDetails = [{ title: o.bundleTitle, type: "bundle", url: `/bundles/${o.bundleSlug}` }];
    }
    const purchasedItems =
      purchasedItemDetails.map((d) => d.title).join(", ") || (o.bundleTitle ? `Bundle: ${o.bundleTitle}` : null);
    const sponsor = sponsoredByOrder.get(o.id);
    const teacherId = teacherByOrder.get(o.id) ?? null;
    const source = (o.clientSource ?? null) as OrderClientSource | null;
    const deviceType = (o.clientDeviceType ?? "unknown") as OrderClientDeviceType;
    const breakdown = orderDiscountBreakdown({
      totalAmount: num(o.totalAmount),
      discountAmount: num(o.discountAmount),
      tcoinsRedeemed: o.tcoinsRedeemed ?? 0,
      promoCodeId: o.promoCodeId,
    });

    byId.set(o.id, {
      id: o.id,
      createdAt: o.createdAt,
      paidAt: o.paidAt,
      studentId: sponsor ? sponsor.studentId : o.userId,
      studentName: sponsor ? sponsor.studentName ?? "Deleted account" : o.studentName ?? "Deleted account",
      studentEmail: sponsor ? sponsor.studentEmail : o.studentEmail,
      studentPhone: sponsor ? sponsor.studentPhone : o.studentPhone || null,
      isSponsored: !!sponsor,
      sponsorship: sponsor ? { productValue: num(sponsor.testPrice), platformFee: num(sponsor.commissionAmount), feePercentage: num(sponsor.platformFeePercentage), paymentMethod: sponsor.paymentMethod ?? "unknown" } : null,
      teacherId,
      teacherName: teacherId ? teacherName.get(teacherId) ?? null : null,
      purchasedItems,
      purchasedItemDetails,
      totalAmount: num(o.totalAmount),
      discountAmount: num(o.discountAmount),
      tcoinsRedeemed: o.tcoinsRedeemed ?? 0,
      discountMethod: breakdown.method,
      originalAmount: breakdown.originalAmount,
      tcoinsValue: breakdown.tcoinsValue,
      status: o.status,
      paymentMethod: o.paymentMethod,
      paymentMode: o.paymentMode,
      paymentTransactionId: o.paymentTransactionId,
      invoiceNumber: o.invoiceNumber,
      promoCodeId: o.promoCodeId,
      promoCode: o.promoCodeSnapshot ?? o.promoCode,
      promoAutoApplied: o.promoAutoApplied,
      refundedAt: o.refundedAt,
      refundReason: o.refundReason,
      paymentFailure:
        o.status === "failed" || o.status === "cancelled"
          ? paymentFailureReason.details({
              paymentErrorCode: o.paymentErrorCode,
              paymentErrorMessage: o.paymentErrorMessage,
              paymentBankMessage: o.paymentBankMessage,
              paymentGatewayStatus: o.paymentGatewayStatus,
            })
          : null,
      store: o.storeHandle
        ? { handle: o.storeHandle, name: o.storeAcademyName || o.storeTeacherName || o.storeHandle }
        : null,
      client: source
        ? {
            source,
            platform: orderPlatform(source, deviceType),
            deviceType,
            osName: o.clientOsName,
            osVersion: o.clientOsVersion,
            browserName: o.clientBrowserName,
            browserVersion: o.clientBrowserVersion,
            deviceBrand: o.clientDeviceBrand,
            deviceModel: o.clientDeviceModel,
            appVersion: o.clientAppVersion,
            screen: o.clientScreen,
            referrer: o.clientReferrer,
            userAgent: o.clientUserAgent,
            ip: o.clientIp,
          }
        : null,
    });
  }

  return ids.map((id) => byId.get(id)).filter((row): row is AdminOrderRow => !!row);
}

