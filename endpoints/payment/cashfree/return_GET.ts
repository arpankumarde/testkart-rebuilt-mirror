import { db } from "../../../helpers/db";
import { settleCashfreeOrder } from "../../../helpers/cashfreeOrders";
import { findLiveTestSlug } from "../../../helpers/findLiveTestSlug";
import { liveTestPath } from "../../../helpers/liveTestRoutes";

/**
 * Where Cashfree sends the student after a cart, bundle, live test, retry or pay link payment
 * (helpers/checkoutGateway). Settles the order from Cashfree's own records, which is safe without
 * a session, then lands where PayU's callback would: pay links on /pay-status (the payer may not
 * be signed in), a live test on its page, other paid orders on the dashboard, failed ones on the
 * order page (which offers Retry), and /payment/callback while Cashfree is still confirming.
 */
const SITE = "https://testkart.in";

const redirect = (path: string) => new Response(null, { status: 302, headers: { Location: `${SITE}${path}`, "Cache-Control": "no-store" } });

async function liveTestOf(orderId: number): Promise<number | null> {
  const row = await db
    .selectFrom("orderItems")
    .innerJoin("liveTests", "liveTests.mockTestId", "orderItems.mockTestId")
    .select("liveTests.id")
    .where("orderItems.orderId", "=", orderId)
    .executeTakeFirst();
  return row?.id ?? null;
}

export async function handle(request: Request) {
  const orderId = Number(new URL(request.url).searchParams.get("order_id"));
  if (!Number.isInteger(orderId) || orderId <= 0) return redirect("/student/orders");

  const order = await db
    .selectFrom("orders")
    .select(["id", "paymentMethod", "payRequestId"])
    .where("id", "=", orderId)
    .executeTakeFirst();
  if (!order || order.paymentMethod !== "cashfree") return redirect("/student/orders");

  let status: string = "pending";
  try {
    status = (await settleCashfreeOrder(order.id)).orderStatus;
  } catch (error) {
    console.error(`[Cashfree Return] settling order ${order.id}:`, error);
  }

  if (order.payRequestId) {
    const state = status === "completed" ? "success" : status === "pending" ? "pending" : "failed";
    return redirect(`/pay-status?status=${state}`);
  }
  if (status === "pending") return redirect(`/payment/callback?gateway=cashfree&order_id=${order.id}`);
  if (status !== "completed") return redirect(`/order/${order.id}?status=failed`);

  const liveTestId = await liveTestOf(order.id).catch(() => null);
  if (liveTestId) {
    const slug = await findLiveTestSlug(liveTestId).catch(() => null);
    const path = slug ? liveTestPath(slug) : `/mock-test/live/${liveTestId}`;
    return redirect(`${path}?status=success&order_id=${order.id}`);
  }
  return redirect(`/student/dashboard?order_id=${order.id}`);
}
