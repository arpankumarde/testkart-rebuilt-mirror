import superjson from "superjson";
import { nanoid } from "nanoid";
import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import { DEFAULT_TEACHER_PLATFORM_FEE } from "../../helpers/getTeacherPlatformFee";
import { assertSoldOnStore, liveSaleFee, liveSaleStore } from "../../helpers/liveSaleStore";
import { getOrderClientInfo } from "../../helpers/orderClientInfo";
import { getOrderAttribution } from "../../helpers/getOrderAttribution";
import { affiliateOrderVisit } from "../../helpers/affiliateOrderVisit";
import { recordFunnelEvent } from "../../helpers/recordFunnelEvent";
import { openCashfreeSession, settleCashfreeOrder } from "../../helpers/cashfreeOrders";
import { cashfreeGatewayEnv, terminateCashfreeOrder } from "../../helpers/cashfree";
import { liveCoursePath } from "../../helpers/liveCourseRules";
import { liveBookingContactProblem } from "../../helpers/liveBookingContact";
import { schema, type OutputType } from "./purchase_POST.schema";
import { assertPayuConfigured, buildPayuLiveFields, liveGatewayFor } from "../../helpers/liveGateway";
import { payuLiveCourseRefPrefix } from "../../helpers/liveOrderRefs";

/**
 * Buy now through the live class gateway (helpers/liveGateway). Live courses take no Tcoins and no
 * promo codes; the order is the full price. On a teacher's store there is no affiliate credit.
 */
export async function handle(request: Request) {
  try {
    const store = await liveSaleStore(request);
    const { user } = await getServerUserSession(request);
    if (user.role !== "student") throw new NotAuthenticatedError("Only students can enrol in live courses.");
    const contactProblem = await liveBookingContactProblem(user.id);
    if (contactProblem) throw new Error(contactProblem);
    const { liveCourseId } = schema.parse(superjson.parse(await request.text()));

    const gateway = await liveGatewayFor(request);
    if (gateway === "payu") assertPayuConfigured();
    const gatewayEnv = gateway === "cashfree" ? cashfreeGatewayEnv() : null;
    const orderRef =
      gateway === "payu" ? `${payuLiveCourseRefPrefix(liveCourseId)}${nanoid(8)}` : `live-course-${liveCourseId}-${nanoid(12)}`;

    // An earlier checkout for this course is stopped at Cashfree before it is cancelled here, so it
    // cannot be paid later. If Cashfree refuses (already paid), it is settled instead: a paid one
    // enrols the student and the check below then turns this purchase away. A PayU checkout cannot
    // be stopped, so it is just cancelled; if it is paid anyway, the PayU callback refunds it.
    const earlier = await db
      .selectFrom("orders")
      .select(["id", "paymentTransactionId", "paymentMethod"])
      .where("userId", "=", user.id)
      .where("status", "=", "pending")
      .where((eb) =>
        eb.or([
          eb.and([eb("paymentMethod", "=", "cashfree"), eb("paymentTransactionId", "like", `live-course-${liveCourseId}-%`)]),
          eb.and([eb("paymentMethod", "=", "payu"), eb("paymentTransactionId", "like", `${payuLiveCourseRefPrefix(liveCourseId)}%`)]),
        ])
      )
      .execute();
    for (const o of earlier) {
      if (o.paymentMethod === "payu" || (o.paymentTransactionId && (await terminateCashfreeOrder(o.paymentTransactionId)))) {
        await db
          .updateTable("orders")
          .set({ status: "cancelled", paymentGatewayStatus: o.paymentMethod === "payu" ? null : "TERMINATED", updatedAt: new Date() })
          .where("id", "=", o.id)
          .where("status", "=", "pending")
          .execute();
      } else {
        await settleCashfreeOrder(o.id).catch((error) => console.error(`Could not settle earlier live course order ${o.id}:`, error));
      }
    }

    const created = await db.transaction().execute(async (trx) => {
      const course = await trx.selectFrom("liveCourses").selectAll().where("id", "=", liveCourseId).executeTakeFirst();
      if (!course || course.status !== "published") throw new Error("This live course is not open for enrolment.");
      assertSoldOnStore(store, course.teacherId);
      if (course.registrationDeadline && new Date(course.registrationDeadline).getTime() <= Date.now()) {
        throw new Error("Registration for this live course has closed.");
      }
      if (course.enrolledCount >= course.seatLimit) throw new Error("This live course is full.");
      if (Number(course.price) <= 0) throw new Error("This live course has no price set.");
      const upcoming = await trx
        .selectFrom("groupLessons")
        .select("id")
        .where("liveCourseId", "=", course.id)
        .where("status", "=", "scheduled")
        .where("startTime", ">", new Date())
        .executeTakeFirst();
      if (!upcoming) throw new Error("This live course has no classes left.");

      const existing = await trx
        .selectFrom("liveCourseEnrollments")
        .select("id")
        .where("liveCourseId", "=", course.id)
        .where("studentId", "=", user.id)
        .where("status", "=", "enrolled")
        .executeTakeFirst();
      if (existing) throw new Error("You are already enrolled in this live course.");

      const amount = Number(course.price).toFixed(2);
      const order = await trx
        .insertInto("orders")
        .values({
          userId: user.id,
          ...getOrderClientInfo(request),
          ...getOrderAttribution(request),
          ...(store ? { storeId: store.id } : await affiliateOrderVisit(request, user.id, trx)),
          totalAmount: amount,
          status: "pending",
          paymentMethod: gateway,
          paymentTransactionId: orderRef,
          gatewayEnv,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      const fee = await liveSaleFee(course.teacherId, store?.id ?? null, trx);
      await trx
        .insertInto("orderItems")
        .values({
          orderId: order.id,
          liveCourseId: course.id,
          priceAtPurchase: amount,
          platformFeePercentage: (fee ?? DEFAULT_TEACHER_PLATFORM_FEE).toFixed(2),
        })
        .execute();

      return { orderId: order.id, amount, title: course.title, slug: course.slug };
    });

    const funnel = () =>
      recordFunnelEvent({
        event: "checkout_started",
        request,
        userId: user.id,
        orderId: created.orderId,
        entityType: "live_course",
        amount: created.amount,
        props: { path: "live_course", gateway, liveCourseId },
      });

    if (gateway === "payu") {
      const payu = buildPayuLiveFields({ txnid: orderRef, amount: Number(created.amount), productInfo: created.title, user });
      await funnel();
      return new Response(superjson.stringify({ gateway: "payu", orderId: created.orderId, payu } satisfies OutputType));
    }

    const session: OutputType = await openCashfreeSession({
      orderId: created.orderId,
      cashfreeOrderId: orderRef,
      amount: Number(created.amount),
      user,
      returnPath: liveCoursePath(created.slug),
      note: created.title.substring(0, 100),
    });
    await funnel();

    return new Response(superjson.stringify(session));
  } catch (error) {
    console.error("Failed to start live course purchase:", error);
    const status = error instanceof NotAuthenticatedError ? 401 : 400;
    const details = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: "Failed to start the payment.", details }), { status });
  }
}
