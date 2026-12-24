import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { OutputType, LibrarySection } from "./details_GET.schema";
import { paymentFailureReason } from "../../helpers/paymentFailureReason";
import { directRetryKind } from "../../helpers/orderPaymentAttempts";
import { teacherNamesForPlanOrders } from "../../helpers/livePackages";
import { groupBundleRows } from "../../helpers/orderBundleRows";
import superjson from "superjson";
import { z } from "zod";

const inputSchema = z.object({
  orderId: z.coerce.number().int().positive(),
});

export async function handle(request: Request) {
  try {
    const { user } = await getServerUserSession(request);
    const url = new URL(request.url);
    const orderId = url.searchParams.get("id");

    const validationResult = inputSchema.safeParse({ orderId });

    if (!validationResult.success) {
      return new Response(
        superjson.stringify({ error: "Invalid order ID provided." }),
        { status: 400 }
      );
    }

    const validatedOrderId = validationResult.data.orderId;

    const order = await db
      .selectFrom("orders")
      .selectAll()
      .where("id", "=", validatedOrderId)
      .where("userId", "=", user.id) // Security check
      .executeTakeFirst();

    if (!order) {
      return new Response(
        superjson.stringify({ error: "Order not found." }),
        { status: 404 }
      );
    }

    // The code as it was at purchase (a teacher can rename it later); older
    // orders have no snapshot and fall back to the code's current text.
    let promoCode: string | null = order.promoCodeSnapshot ?? null;
    if (!promoCode && order.promoCodeId) {
      const promo = await db
        .selectFrom("promoCodes")
        .select("code")
        .where("id", "=", order.promoCodeId)
        .executeTakeFirst();
      promoCode = promo?.code ?? null;
    }

    const discountAmount = order.discountAmount ? parseFloat(order.discountAmount) : 0;
    const totalAmount = parseFloat(order.totalAmount);
    const subtotal = parseFloat((totalAmount + discountAmount).toFixed(2));

    // Fetch all order items with LEFT JOINs on all product tables
    const rawItems = await db
      .selectFrom("orderItems")
      .leftJoin("mockTests", "orderItems.mockTestId", "mockTests.id")
      .leftJoin("courses", "orderItems.courseId", "courses.id")
      .leftJoin("digitalProducts", "orderItems.digitalProductId", "digitalProducts.id")
      .leftJoin("liveCourses", "orderItems.liveCourseId", "liveCourses.id")
      .leftJoin("teachers as mentor", "orderItems.mentorshipTeacherId", "mentor.id")
      .leftJoin("courseBundles as itemBundle", "orderItems.bundleId", "itemBundle.id")
      .where("orderItems.orderId", "=", validatedOrderId)
      .select([
        "orderItems.id as orderItemId",
        "orderItems.priceAtPurchase",
        "orderItems.mockTestId",
        "orderItems.courseId",
        "orderItems.digitalProductId",
        "orderItems.liveCourseId",
        "orderItems.mentorshipTeacherId",
        "orderItems.mentorshipDurationMinutes",
        "orderItems.accessPlanId",
        "mockTests.title as mockTestTitle",
        "mockTests.thumbnailUrl as mockTestThumbnail",
        "courses.title as courseTitle",
        "courses.thumbnailImageUrl as courseThumbnail",
        "digitalProducts.title as digitalProductTitle",
        "digitalProducts.thumbnailUrl as digitalProductThumbnail",
        "liveCourses.title as liveCourseTitle",
        "liveCourses.slug as liveCourseSlug",
        "liveCourses.thumbnailUrl as liveCourseThumbnail",
        "mentor.displayName as mentorName",
        "orderItems.bundleId as itemBundleId",
        "itemBundle.title as itemBundleTitle",
        "itemBundle.slug as itemBundleSlug",
        "itemBundle.thumbnailUrl as itemBundleThumbnail",
      ])
      .orderBy("orderItems.id")
      .execute();

    // Resolve the bundle (if any) as an additional top-level item
    let bundleItem = null;
    if (order.bundleId) {
      const bundle = await db
        .selectFrom("courseBundles")
        .select(["id", "slug", "title", "thumbnailUrl", "price"])
        .where("id", "=", order.bundleId)
        .executeTakeFirst();

      if (bundle) {
        bundleItem = {
          orderItemId: -1, // synthetic id for bundle
          mockTestId: null,
          courseId: null,
          digitalProductId: null,
          bundleId: bundle.id,
          bundleSlug: bundle.slug,
          itemType: "bundle" as const,
          title: bundle.title,
          thumbnailUrl: bundle.thumbnailUrl,
          priceAtPurchase: parseFloat(order.totalAmount),
          accessPlanId: order.bundleAccessPlanId,
        };
      }
    }

    const items = groupBundleRows(rawItems).map(({ row: item, price }) => {
      if (item.itemBundleId != null) {
        return {
          orderItemId: item.orderItemId,
          mockTestId: null,
          courseId: null,
          digitalProductId: null,
          bundleId: item.itemBundleId,
          bundleSlug: item.itemBundleSlug,
          itemType: "bundle" as const,
          title: item.itemBundleTitle ?? "Bundle",
          thumbnailUrl: item.itemBundleThumbnail,
          priceAtPurchase: price,
        };
      } else if (item.mockTestId != null) {
        return {
          orderItemId: item.orderItemId,
          mockTestId: item.mockTestId,
          courseId: null,
          digitalProductId: null,
          bundleId: null,
          itemType: "test" as const,
          title: item.mockTestTitle ?? "Unknown Test",
          thumbnailUrl: item.mockTestThumbnail,
          priceAtPurchase: parseFloat(item.priceAtPurchase),
          accessPlanId: item.accessPlanId,
        };
      } else if (item.courseId != null) {
        return {
          orderItemId: item.orderItemId,
          mockTestId: null,
          courseId: item.courseId,
          digitalProductId: null,
          bundleId: null,
          itemType: "course" as const,
          title: item.courseTitle ?? "Unknown Course",
          thumbnailUrl: item.courseThumbnail,
          priceAtPurchase: parseFloat(item.priceAtPurchase),
          accessPlanId: item.accessPlanId,
        };
      } else if (item.digitalProductId != null) {
        return {
          orderItemId: item.orderItemId,
          mockTestId: null,
          courseId: null,
          digitalProductId: item.digitalProductId,
          bundleId: null,
          itemType: "product" as const,
          title: item.digitalProductTitle ?? "Unknown Product",
          thumbnailUrl: item.digitalProductThumbnail,
          priceAtPurchase: parseFloat(item.priceAtPurchase),
          accessPlanId: item.accessPlanId,
        };
      } else if (item.liveCourseId != null) {
        return {
          orderItemId: item.orderItemId,
          mockTestId: null,
          courseId: null,
          digitalProductId: null,
          bundleId: null,
          liveCourseId: item.liveCourseId,
          liveCourseSlug: item.liveCourseSlug,
          itemType: "liveCourse" as const,
          title: item.liveCourseTitle ?? "Live course",
          thumbnailUrl: item.liveCourseThumbnail,
          priceAtPurchase: parseFloat(item.priceAtPurchase),
        };
      } else if (item.mentorshipTeacherId != null) {
        const minutes = item.mentorshipDurationMinutes;
        const kind = minutes ? `1:1 class (${minutes} min)` : "1:1 class";
        return {
          orderItemId: item.orderItemId,
          mockTestId: null,
          courseId: null,
          digitalProductId: null,
          bundleId: null,
          itemType: "mentorship" as const,
          title: item.mentorName ? `${kind} - ${item.mentorName}` : kind,
          thumbnailUrl: null,
          priceAtPurchase: parseFloat(item.priceAtPurchase),
        };
      } else {
        // Fallback for unrecognized item types
        return {
          orderItemId: item.orderItemId,
          mockTestId: null,
          courseId: null,
          digitalProductId: null,
          bundleId: null,
          itemType: "test" as const,
          title: "Unknown Item",
          thumbnailUrl: null,
          priceAtPurchase: parseFloat(item.priceAtPurchase),
        };
      }
    });

    // A 1:1 plan order (package cycle, renewal or Pay now) has no orderItems rows at all;
    // synthesize one item naming the plan's teacher.
    let planItem = null;
    if (rawItems.length === 0 && !order.bundleId) {
      const planTeacher = (await teacherNamesForPlanOrders([order])).get(order.id);
      if (planTeacher) {
        planItem = {
          orderItemId: -1, // synthetic id, as for bundles
          mockTestId: null,
          courseId: null,
          digitalProductId: null,
          bundleId: null,
          itemType: "liveClassPlan" as const,
          title: `1:1 class plan - ${planTeacher}`,
          thumbnailUrl: null,
          priceAtPurchase: totalAmount,
        };
      }
    }

    // If the order has a bundle and no individual items were returned, use the bundle item
    const resolvedItems =
      items.length > 0 ? items : bundleItem ? [bundleItem] : planItem ? [planItem] : [];

    const librarySections: LibrarySection[] = [];
    if (order.status === "completed") {
      const bundleContents = order.bundleId
        ? await db
            .selectFrom("courseBundleItems")
            .select(["mockTestId", "courseId", "digitalProductId"])
            .where("bundleId", "=", order.bundleId)
            .execute()
        : [];
      const purchased = [...rawItems, ...bundleContents];

      const testIds = purchased.flatMap((item) => (item.mockTestId != null ? [item.mockTestId] : []));
      // Live tests are left out of the student's Mock Tests list and have their own page.
      const liveTestRows = testIds.length
        ? await db.selectFrom("liveTests").select("mockTestId").where("mockTestId", "in", testIds).execute()
        : [];
      const liveTestIds = new Set(liveTestRows.map((row) => row.mockTestId));

      if (testIds.some((id) => !liveTestIds.has(id))) librarySections.push("tests");
      if (testIds.some((id) => liveTestIds.has(id))) librarySections.push("liveTests");
      if (purchased.some((item) => item.courseId != null)) librarySections.push("courses");
      if (purchased.some((item) => item.digitalProductId != null)) librarySections.push("notes");
      if (rawItems.some((item) => item.liveCourseId != null)) librarySections.push("liveCourses");
      if (planItem || rawItems.some((item) => item.mentorshipTeacherId != null)) librarySections.push("classes");
    }

    const failure =
      order.status === "failed" || order.status === "cancelled"
        ? paymentFailureReason.describe({
            paymentErrorCode: order.paymentErrorCode,
            paymentErrorMessage: order.paymentErrorMessage,
            paymentBankMessage: order.paymentBankMessage,
            paymentGatewayStatus: order.paymentGatewayStatus,
          })
        : null;

    const orderDetails = {
      id: order.id,
      status: order.status,
      storeId: order.storeId,
      subtotal,
      discountAmount,
      promoCode,
      totalAmount,
      createdAt: order.createdAt,
      paymentTransactionId: order.paymentTransactionId,
      items: resolvedItems,
      librarySections,
      paymentFailure: failure ? { reason: failure.reason, message: failure.payerMessage } : null,
      refund:
        order.status === "refunded"
          ? { refundedAt: order.refundedAt, reason: order.refundReason }
          : null,
      retryInPlace:
        !rawItems.some((item) => item.itemBundleId != null) &&
        directRetryKind({
          ...order,
          paymentFailure: {
            paymentErrorCode: order.paymentErrorCode,
            paymentErrorMessage: order.paymentErrorMessage,
            paymentBankMessage: order.paymentBankMessage,
            paymentGatewayStatus: order.paymentGatewayStatus,
          },
        }) !== null,
    };

    return new Response(
      superjson.stringify(orderDetails satisfies OutputType)
    );
  } catch (error) {
    console.error("Failed to fetch order details:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(
      superjson.stringify({
        error: "Failed to fetch order details.",
        details: errorMessage,
      }),
      { status: 500 }
    );
  }
}