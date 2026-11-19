/**
 * The Analytics summary and sales figures for one teacher, shared by the
 * teacher's own Analytics endpoints and the admin teacher insights endpoint so
 * an admin always sees exactly what the teacher sees.
 */
import { sql } from "kysely";
import { db } from "./db";
import { buildTeacherSaleRowsSql } from "./teacherEarningsSql";
import { orderHasTeacherContentSql, paidAttemptSql } from "./teacherAnalyticsSql";
import { Row, get, num, str, date, isoDay, analyticsWindow, AnalyticsRange } from "./teacherAnalyticsTime";
import { TeacherMixKind, TeacherMixKindValues } from "../endpoints/teacher/dashboard/overview_GET.schema";
import type {
  OutputType as SummaryOutput,
  AnalyticsSummaryPoint,
} from "../endpoints/teacher/analytics/summary_GET.schema";
import type {
  OutputType as SalesOutput,
  AnalyticsSalesPoint,
  AnalyticsKindTotal,
  AnalyticsCouponSide,
  AnalyticsTopCode,
} from "../endpoints/teacher/analytics/sales_GET.schema";

type Tally = { net: number; gross: number; orders: number; freeOrders: number };

const emptyTally = (): Tally => ({ net: 0, gross: 0, orders: 0, freeOrders: 0 });

export async function computeTeacherAnalyticsSummary(teacherId: number, range: AnalyticsRange): Promise<SummaryOutput> {
  const window = analyticsWindow(range);
  const { previousStart, currentStart, currentStartDay } = window;
  const mine = orderHasTeacherContentSql(teacherId);

  // Everything is read across the full span (previous window start through
  // today) once, then split in JS on the current window's first day.
  const [saleRows, eventRows, trafficRows] = await Promise.all([
    sql<Row>`
      SELECT earnings, gross, sold_at, order_id
      FROM ${buildTeacherSaleRowsSql(teacherId, { start: previousStart })} sales
      WHERE sold_at IS NOT NULL
    `.execute(db),

    // Refunded orders and review ratings in one round trip. Ratings come
    // from the review rows themselves; the stored rating and review-count
    // columns on the content tables are never recalculated.
    sql<Row>`
      SELECT 'refund'::text AS event, o.created_at AS at, 0 AS rating
      FROM orders o
      WHERE o.status = 'refunded'
        AND o.created_at >= ${previousStart}
        AND (
          EXISTS (
            SELECT 1 FROM order_items oi
            LEFT JOIN mock_tests mt ON mt.id = oi.mock_test_id
            LEFT JOIN courses c ON c.id = oi.course_id
            LEFT JOIN digital_products dp ON dp.id = oi.digital_product_id
            WHERE oi.order_id = o.id
              AND (mt.teacher_id = ${teacherId} OR c.teacher_id = ${teacherId} OR dp.teacher_id = ${teacherId})
          )
          OR EXISTS (
            SELECT 1 FROM course_bundles cb WHERE cb.id = o.bundle_id AND cb.teacher_id = ${teacherId}
          )
        )
      UNION ALL
      SELECT 'review'::text, r.created_at, r.rating
      FROM reviews r
      LEFT JOIN mock_tests mt ON mt.id = r.mock_test_id
      LEFT JOIN courses c ON c.id = r.course_id
      LEFT JOIN digital_products dp ON dp.id = r.digital_product_id
      WHERE r.created_at >= ${previousStart}
        AND (mt.teacher_id = ${teacherId} OR c.teacher_id = ${teacherId} OR dp.teacher_id = ${teacherId})
    `.execute(db),

    sql<Row>`
      SELECT
        count(DISTINCT se.session_id) FILTER (WHERE se.created_at >= ${currentStart}) AS visitors_current,
        count(DISTINCT se.session_id) FILTER (WHERE se.created_at < ${currentStart}) AS visitors_previous,
        count(*) FILTER (WHERE se.created_at >= ${currentStart}) AS views_current,
        count(*) FILTER (WHERE se.created_at < ${currentStart}) AS views_previous,
        (SELECT count(*) FROM orders o WHERE o.created_at >= ${currentStart} AND ${paidAttemptSql} AND ${mine}) AS attempts_current,
        (SELECT count(*) FROM orders o WHERE o.created_at >= ${previousStart} AND o.created_at < ${currentStart}
           AND ${paidAttemptSql} AND ${mine}) AS attempts_previous,
        (SELECT count(*) FROM orders o WHERE o.created_at >= ${currentStart} AND o.status IN ('completed', 'refunded')
           AND ${paidAttemptSql} AND ${mine}) AS paid_current,
        (SELECT count(*) FROM orders o WHERE o.created_at >= ${previousStart} AND o.created_at < ${currentStart}
           AND o.status IN ('completed', 'refunded') AND ${paidAttemptSql} AND ${mine}) AS paid_previous,
        (SELECT min(created_at) FROM storefront_events) AS tracking_since
      FROM storefront_events se
      WHERE se.teacher_id = ${teacherId} AND se.event_type = 'view' AND se.created_at >= ${previousStart}
    `.execute(db),
  ]);

  // An order can hold several of the teacher's items, so money is summed
  // per order first and the order is then counted once, as paid or free.
  const orders = new Map<number, { day: string; net: number; gross: number }>();
  for (const row of saleRows.rows) {
    const orderId = num(get(row, "order_id"));
    const order = orders.get(orderId) ?? {
      day: isoDay(date(get(row, "sold_at")).getTime()),
      net: 0,
      gross: 0,
    };
    order.net += num(get(row, "earnings"));
    order.gross += num(get(row, "gross"));
    orders.set(orderId, order);
  }

  const current = emptyTally();
  const previous = emptyTally();
  const byBucket = new Map<string, Tally>();
  const add = (tally: Tally, order: { net: number; gross: number }) => {
    tally.net += order.net;
    tally.gross += order.gross;
    if (order.gross > 0) tally.orders += 1;
    else tally.freeOrders += 1;
  };

  for (const order of orders.values()) {
    if (order.day >= currentStartDay) {
      add(current, order);
      const key = window.bucketOf(order.day);
      const bucket = byBucket.get(key) ?? emptyTally();
      add(bucket, order);
      byBucket.set(key, bucket);
    } else {
      add(previous, order);
    }
  }

  let refundsCurrent = 0;
  let refundsPrevious = 0;
  const ratings = { current: { sum: 0, count: 0 }, previous: { sum: 0, count: 0 } };
  for (const row of eventRows.rows) {
    const isCurrent = isoDay(date(get(row, "at")).getTime()) >= currentStartDay;
    if (get(row, "event") === "refund") {
      if (isCurrent) refundsCurrent += 1;
      else refundsPrevious += 1;
    } else {
      const side = isCurrent ? ratings.current : ratings.previous;
      side.sum += num(get(row, "rating"));
      side.count += 1;
    }
  }

  const traffic = trafficRows.rows[0] ?? {};

  const aov = (tally: Tally) => (tally.orders === 0 ? 0 : tally.gross / tally.orders);
  const rate = (refunds: number, completed: number) =>
    refunds + completed === 0 ? 0 : (refunds / (refunds + completed)) * 100;
  const average = (side: { sum: number; count: number }) => (side.count === 0 ? 0 : side.sum / side.count);

  const series: AnalyticsSummaryPoint[] = window.buckets.map((key) => {
    const bucket = byBucket.get(key);
    return {
      bucket: key,
      net: bucket?.net ?? 0,
      gross: bucket?.gross ?? 0,
      orders: bucket?.orders ?? 0,
      averageOrderValue: bucket ? aov(bucket) : 0,
    };
  });

  return {
    range,
    bucket: window.bucket,
    generatedAt: new Date(),
    trackingSince: get(traffic, "tracking_since") ? date(get(traffic, "tracking_since")) : null,
    kpis: {
      net: { current: current.net, previous: previous.net },
      gross: { current: current.gross, previous: previous.gross },
      orders: { current: current.orders, previous: previous.orders },
      freeOrders: { current: current.freeOrders, previous: previous.freeOrders },
      averageOrderValue: { current: aov(current), previous: aov(previous) },
      refunds: { current: refundsCurrent, previous: refundsPrevious },
      refundRate: {
        current: rate(refundsCurrent, current.orders),
        previous: rate(refundsPrevious, previous.orders),
      },
      averageRating: { current: average(ratings.current), previous: average(ratings.previous) },
      reviews: { current: ratings.current.count, previous: ratings.previous.count },
      visitors: { current: num(get(traffic, "visitors_current")), previous: num(get(traffic, "visitors_previous")) },
      views: { current: num(get(traffic, "views_current")), previous: num(get(traffic, "views_previous")) },
      paymentAttempts: { current: num(get(traffic, "attempts_current")), previous: num(get(traffic, "attempts_previous")) },
      paymentsPaid: { current: num(get(traffic, "paid_current")), previous: num(get(traffic, "paid_previous")) },
    },
    series,
  };
}

const TOP_CODES = 5;

type SalesOrder = {
  day: string;
  gross: number;
  net: number;
  discount: number;
  promoCodeId: number | null;
  code: string | null;
  ownCode: boolean;
};

const emptySide = (): AnalyticsCouponSide => ({ orders: 0, gross: 0, net: 0, discount: 0 });

export async function computeTeacherAnalyticsSales(teacherId: number, range: AnalyticsRange): Promise<SalesOutput> {
  const window = analyticsWindow(range);

  const saleRows = await sql<Row>`
    SELECT sales.earnings, sales.gross, sales.discount, sales.sold_at, sales.order_id, sales.kind,
           sales.promo_code_id, pc.code::text AS code,
           (pc.created_by_teacher_id = ${teacherId}) AS own_code
    FROM ${buildTeacherSaleRowsSql(teacherId, { start: window.currentStart })} sales
    LEFT JOIN promo_codes pc ON pc.id = sales.promo_code_id
    WHERE sales.sold_at IS NOT NULL
  `.execute(db);

  const kinds = new Map<TeacherMixKind, AnalyticsKindTotal>(
    TeacherMixKindValues.map((kind) => [kind, { kind, gross: 0, net: 0, paidUnits: 0, freeUnits: 0 }])
  );
  const orders = new Map<number, SalesOrder>();

  for (const row of saleRows.rows) {
    const gross = num(get(row, "gross"));
    const net = num(get(row, "earnings"));
    const rawKind = str(get(row, "kind")) as TeacherMixKind;
    const kind = kinds.get(rawKind) ?? kinds.get("mock_test")!;
    kind.gross += gross;
    kind.net += net;
    if (gross > 0) kind.paidUnits += 1;
    else kind.freeUnits += 1;

    const orderId = num(get(row, "order_id"));
    const promoCodeId = get(row, "promo_code_id");
    const code = get(row, "code");
    const order: SalesOrder = orders.get(orderId) ?? {
      day: isoDay(date(get(row, "sold_at")).getTime()),
      gross: 0,
      net: 0,
      discount: 0,
      promoCodeId: promoCodeId === null || promoCodeId === undefined ? null : num(promoCodeId),
      code: code ? str(code) : null,
      ownCode: get(row, "own_code") === true,
    };
    order.gross += gross;
    order.net += net;
    order.discount += num(get(row, "discount"));
    orders.set(orderId, order);
  }

  const byBucket = new Map<string, AnalyticsSalesPoint>();
  const withCode = emptySide();
  const withoutCode = emptySide();
  const codes = new Map<number, AnalyticsTopCode>();
  let redemptions = 0;
  let codeDiscount = 0;
  const totals = { gross: 0, net: 0, fee: 0, orders: 0 };

  for (const order of orders.values()) {
    const key = window.bucketOf(order.day);
    const point = byBucket.get(key) ?? { bucket: key, gross: 0, net: 0, fee: 0, orders: 0 };
    point.gross += order.gross;
    point.net += order.net;
    if (order.gross > 0) point.orders += 1;
    byBucket.set(key, point);

    totals.gross += order.gross;
    totals.net += order.net;
    if (order.gross > 0) totals.orders += 1;

    if (order.promoCodeId !== null) {
      redemptions += 1;
      codeDiscount += order.discount;
      const entry = codes.get(order.promoCodeId) ?? {
        code: order.code ?? "Removed code",
        ownCode: order.ownCode,
        redemptions: 0,
        gross: 0,
        discount: 0,
      };
      entry.redemptions += 1;
      entry.gross += order.gross;
      entry.discount += order.discount;
      codes.set(order.promoCodeId, entry);
    }

    if (order.gross > 0) {
      const side = order.promoCodeId !== null ? withCode : withoutCode;
      side.orders += 1;
      side.gross += order.gross;
      side.net += order.net;
      side.discount += order.discount;
    }
  }
  totals.fee = totals.gross - totals.net;

  const series: AnalyticsSalesPoint[] = window.buckets.map((key) => {
    const point = byBucket.get(key) ?? { bucket: key, gross: 0, net: 0, fee: 0, orders: 0 };
    return { ...point, fee: point.gross - point.net };
  });

  const topCodes = [...codes.values()]
    .sort((a, b) => b.redemptions - a.redemptions || b.gross - a.gross)
    .slice(0, TOP_CODES);

  return {
    range,
    bucket: window.bucket,
    generatedAt: new Date(),
    totals,
    series,
    byKind: [...kinds.values()],
    coupons: { redemptions, discount: codeDiscount, paidWithCode: withCode, paidWithoutCode: withoutCode, topCodes },
  };
}
