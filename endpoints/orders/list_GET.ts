import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { teacherNamesForPlanOrders } from "../../helpers/livePackages";
import { OutputType } from "./list_GET.schema";
import superjson from "superjson";
import { sql } from "kysely";

export async function handle(request: Request) {
  try {
    const { user } = await getServerUserSession(request);

    if (user.role !== "student" && user.role !== "admin") {
      return new Response(
        superjson.stringify({ error: "Unauthorized access." }),
        { status: 403 }
      );
    }

    const orders = await db
      .selectFrom("orders")
      .leftJoin("orderItems as oi", "oi.orderId", "orders.id")
      .leftJoin("courseBundles", "orders.bundleId", "courseBundles.id")
      .select([
        "orders.id",
        "orders.createdAt",
        "orders.status",
        "orders.totalAmount",
        "orders.paymentMethod",
        "orders.paymentTransactionId",
        "courseBundles.title as bundleTitle",
        sql<boolean>`(orders.invoice_number IS NOT NULL OR EXISTS(SELECT 1 FROM creator_sales_invoices i WHERE i.order_id=orders.id))`.as("invoiceAvailable"),
        sql<boolean>`(orders.invoice_number IS NULL AND coalesce((SELECT sum(i.gross_paise) FROM creator_sales_invoices i WHERE i.order_id=orders.id),0)<round(orders.total_amount*100))`.as("invoicePartial"),
        // Use sql.raw to cast the count to an integer, as it comes back as a bigint string by default
        // A bundle bought next to other items has a row per thing inside it and counts once.
        sql<number>`CAST(COUNT(oi.id) FILTER (WHERE oi.bundle_id IS NULL) + COUNT(DISTINCT oi.bundle_id) AS INTEGER)`.as("itemCount"),
      ])
      .where("orders.userId", "=", user.id)
      .groupBy(["orders.id", "courseBundles.title"])
      .orderBy("orders.createdAt", "desc")
      .execute();

    // Item names for cart orders; a bundle order is named after its bundle.
    const cartOrderIds = orders.filter((o) => !o.bundleTitle).map((o) => o.id);
    const itemRows = cartOrderIds.length
      ? await db
          .selectFrom("orderItems")
          .leftJoin("mockTests", "orderItems.mockTestId", "mockTests.id")
          .leftJoin("courses", "orderItems.courseId", "courses.id")
          .leftJoin("digitalProducts", "orderItems.digitalProductId", "digitalProducts.id")
          .leftJoin("liveCourses", "orderItems.liveCourseId", "liveCourses.id")
          .leftJoin("teachers as mentor", "orderItems.mentorshipTeacherId", "mentor.id")
          .leftJoin("courseBundles as itemBundle", "orderItems.bundleId", "itemBundle.id")
          .where("orderItems.orderId", "in", cartOrderIds)
          .select([
            "orderItems.orderId",
            "mockTests.title as testTitle",
            "courses.title as courseTitle",
            "digitalProducts.title as productTitle",
            "liveCourses.title as liveCourseTitle",
            "mentor.displayName as mentorName",
            "itemBundle.title as itemBundleTitle",
          ])
          .orderBy("orderItems.id", "asc")
          .execute()
      : [];

    const titlesByOrder = new Map<number, string[]>();
    for (const row of itemRows) {
      const title =
        row.itemBundleTitle ??
        row.testTitle ??
        row.courseTitle ??
        row.productTitle ??
        row.liveCourseTitle ??
        (row.mentorName ? `1:1 class - ${row.mentorName}` : null);
      if (!title) continue;
      const list = titlesByOrder.get(row.orderId) ?? [];
      if (row.itemBundleTitle && list.includes(title)) continue;
      list.push(title);
      titlesByOrder.set(row.orderId, list);
    }

    // A 1:1 plan order (package cycle, renewal or Pay now) has no orderItems rows at all;
    // name it after the plan's teacher.
    const planTeacherNames = await teacherNamesForPlanOrders(
      orders.filter((o) => !o.bundleTitle && o.itemCount === 0)
    );

    const result: OutputType = {
      orders: orders.map(({ bundleTitle, paymentMethod, paymentTransactionId, ...order }) => {
        const titles = titlesByOrder.get(order.id) ?? [];
        const planTeacher = planTeacherNames.get(order.id);
        return {
          ...order,
          title:
            bundleTitle ??
            (titles.length > 1
              ? `${titles[0]} and ${titles.length - 1} more`
              : titles[0] ??
                (planTeacher ? `1:1 class plan - ${planTeacher}` : `Order #${order.id}`)),
        };
      }),
    };

    return new Response(superjson.stringify(result));
  } catch (error) {
    console.error("Error fetching student orders:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 500,
    });
  }
}