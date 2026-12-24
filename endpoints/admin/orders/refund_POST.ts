import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { schema, OutputType } from "./refund_POST.schema";
import superjson from "superjson";
import { revokeOrderAccess, RevokeOrderAccessResult } from "../../../helpers/revokeOrderAccess";
import { sendEmail } from "../../../helpers/sendEmail";
import { emailTemplatesExtra } from "../../../helpers/emailTemplatesExtra";
import { stopLivePackage } from "../../../helpers/livePackages";
import { cashfreeGatewayEnv } from "../../../helpers/cashfree";
import { startCashfreeRefund } from "../../../helpers/liveCourseServer";
import { liveBookingStoreId } from "../../../helpers/liveSaleStore";
import { loadStoreEmailBrand } from "../../../helpers/storeEmail";
import { storeSender } from "../../../helpers/storeEmailBrand";

const refuse = (order: { id: number; status: string }, message: string, status = 400) =>
  new Response(
    superjson.stringify({
      success: false,
      message,
      order: { id: order.id, previousStatus: order.status, newStatus: order.status },
    } as OutputType),
    { status }
  );

export async function handle(request: Request) {
  try {
    const admin = await getAdminServerSessionOrThrow(request);

    const json = superjson.parse(await request.text());
    const { orderId, reason } = schema.parse(json);

    const order = await db
      .selectFrom("orders")
      .select(["id", "status", "paymentMethod", "paymentTransactionId", "totalAmount", "gatewayEnv"])
      .where("id", "=", orderId)
      .executeTakeFirst();

    if (!order) {
      return new Response(
        superjson.stringify({
          success: false,
          message: "Order not found",
          order: null,
        } satisfies OutputType),
        { status: 404 }
      );
    }

    if (order.status !== "completed") {
      return new Response(
        superjson.stringify({
          success: false,
          message: `Only completed orders can be refunded. Current status is '${order.status}'`,
          order: {
            id: order.id,
            previousStatus: order.status,
            newStatus: order.status,
          },
        } satisfies OutputType),
        { status: 400 }
      );
    }

    const sponsorship = await db.selectFrom("teacherSponsoredEnrollments").select("id").where("orderId", "=", orderId).executeTakeFirst();
    if (sponsorship) return refuse(order, "Sponsorship fees are paid by the teacher, not the student. Reconcile sponsorship refunds manually before revoking access.");

    // Cashfree orders get their money back through Cashfree before the order is marked refunded;
    // the refund id is fixed per order, so pressing Refund again never pays out twice.
    let gatewayNote = "";
    if (order.paymentMethod === "cashfree" && Number(order.totalAmount) > 0) {
      if (!order.paymentTransactionId) {
        return refuse(order, "This Cashfree order has no Cashfree order id, so it cannot be refunded here.");
      }
      if (order.gatewayEnv && order.gatewayEnv !== cashfreeGatewayEnv()) {
        return refuse(order, `This order was paid in Cashfree ${order.gatewayEnv} mode, which is not the mode the site runs in now.`);
      }
      try {
        const refund = await startCashfreeRefund({
          orderId: order.id,
          cashfreeOrderId: order.paymentTransactionId,
          refundId: `admin-${order.id}`,
          amount: Number(order.totalAmount),
          note: "Refund by Testkart",
          source: "admin",
          reason,
          createdBy: admin.fullName,
        });
        gatewayNote = ` Cashfree refund started (${refund.refund_status ?? "PENDING"}); it usually reaches the student in 5-7 working days.`;
      } catch (error) {
        const message = error instanceof Error ? error.message : "unknown error";
        return refuse(order, `Cashfree did not accept the refund, so nothing was changed: ${message}`, 502);
      }
    } else if (order.paymentMethod === "cashfree_mandate") {
      return refuse(
        order,
        "This is a live class autopay payment. Refund it in the Cashfree dashboard (Subscriptions), then cancel the package from 1:1 live classes."
      );
    } else if (order.paymentMethod === "payu_mandate") {
      return refuse(
        order,
        "This is a live class autopay payment. Refund it in the PayU dashboard, then cancel the package from 1:1 live classes."
      );
    }

    let revoked: RevokeOrderAccessResult | null = null;

    await db.transaction().execute(async (trx) => {
      const lockedOrder = await trx
        .selectFrom("orders")
        .select(["status", "userId"])
        .where("id", "=", orderId)
        .forUpdate()
        .executeTakeFirst();

      if (!lockedOrder || lockedOrder.status !== "completed") {
        return;
      }

      await trx
        .updateTable("orders")
        .set({ status: "refunded", refundedAt: new Date(), refundReason: reason, updatedAt: new Date() })
        .where("id", "=", orderId)
        .execute();

      // A refund takes back what the order unlocked, except items the student
      // also holds through another completed order. Counters are re-synced inside.
      revoked = await revokeOrderAccess(trx, orderId);
    });

    if (revoked) {
      const { removed, cancelledBookingIds, livePackageId } = revoked as RevokeOrderAccessResult;
      await emailCancelledBookings(cancelledBookingIds, reason);
      if (livePackageId) {
        try {
          await stopLivePackage(livePackageId, { by: "admin", reason: `Order refunded: ${reason}`, finalStatus: "cancelled" });
        } catch (stopError) {
          console.error(`[RefundOrder] Could not stop live package ${livePackageId}:`, stopError);
        }
      }

      const accessNote =
        removed > 0
          ? ` ${removed} ${removed === 1 ? "item was" : "items were"} removed from the student's account.`
          : " The student had nothing left to remove from this order.";

      return new Response(
        superjson.stringify({
          success: true,
          message: `Order refunded.${accessNote}${gatewayNote}`,
          order: {
            id: orderId,
            previousStatus: order.status,
            newStatus: "refunded",
          },
        } satisfies OutputType)
      );
    } else {
      return new Response(
        superjson.stringify({
          success: false,
          message: `Failed to refund the order. It might have been altered concurrently.`,
          order: {
            id: orderId,
            previousStatus: order.status,
            newStatus: order.status,
          },
        } satisfies OutputType),
        { status: 409 }
      );
    }
  } catch (error) {
    console.error("[RefundOrder] Error:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 500,
    });
  }
}

async function emailCancelledBookings(bookingIds: string[], reason: string) {
  if (bookingIds.length === 0) return;
  try {
    const bookings = await db
      .selectFrom("mentorshipBookings")
      .innerJoin("students as student", "student.id", "mentorshipBookings.studentId")
      .innerJoin("teachers as teacher", "teacher.id", "mentorshipBookings.teacherId")
      .select([
        "mentorshipBookings.id",
        "mentorshipBookings.scheduledAt",
        "mentorshipBookings.durationMinutes",
        "mentorshipBookings.isTrial",
        "student.email as studentEmail",
        "student.displayName as studentName",
        "teacher.email as teacherEmail",
        "teacher.displayName as teacherName",
      ])
      .where("mentorshipBookings.id", "in", bookingIds)
      .execute();

    for (const booking of bookings) {
      const sessionLabel = `${booking.isTrial ? "Trial " : ""}1:1 session (${booking.durationMinutes} min)`;
      const cancelReason = `Order refunded: ${reason}`;
      if (booking.studentEmail) {
        const store = await loadStoreEmailBrand(await liveBookingStoreId(booking.id));
        const tmpl = emailTemplatesExtra.mentorshipBookingCancelled(
          booking.studentName,
          booking.teacherName,
          sessionLabel,
          booking.scheduledAt,
          cancelReason,
          true,
          store
        );
        await sendEmail({ to: booking.studentEmail, ...tmpl, ...storeSender(store) });
      }
      if (booking.teacherEmail) {
        const tmpl = emailTemplatesExtra.mentorshipBookingCancelled(
          booking.teacherName,
          booking.studentName,
          sessionLabel,
          booking.scheduledAt,
          cancelReason,
          false
        );
        await sendEmail({ to: booking.teacherEmail, ...tmpl });
      }
    }
  } catch (emailError) {
    console.error("[RefundOrder] Failed to send 1:1 cancellation emails:", emailError);
  }
}

