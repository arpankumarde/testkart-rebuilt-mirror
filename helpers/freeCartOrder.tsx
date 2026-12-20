import { sql, Transaction } from "kysely";
import { DB } from "./schema";
import { clearPaidCart } from "./cartBundleServer";
import type { FreeCartOrder } from "../endpoints/payment/payu/initiate_POST.schema";

type CartLine = {
  mockTestId: number | null;
  courseId: number | null;
  digitalProductId: number | null;
};

const idsOf = (ids: (number | null)[]): number[] => ids.filter((id): id is number => id !== null);

/**
 * Gives the student the items of an order that completed without a payment. Runs inside the
 * transaction that creates the order. Only rows this call adds are counted, so an item the student
 * already had (a renewal) does not raise its totals. Access end dates come afterwards from
 * ensureOrderCompletionSideEffects.
 */
export async function grantFreeOrderItems(
  trx: Transaction<DB>,
  args: { userId: number; orderId: number; lines: CartLine[] }
): Promise<void> {
  const { userId, orderId, lines } = args;
  const now = new Date();
  const mockTestIds = idsOf(lines.map((l) => l.mockTestId));
  const courseIds = idsOf(lines.map((l) => l.courseId));
  const productIds = idsOf(lines.map((l) => l.digitalProductId));

  if (mockTestIds.length > 0) {
    const added = await trx
      .insertInto("mockTestEnrollments")
      .values(mockTestIds.map((mockTestId) => ({ studentId: userId, mockTestId, orderId, enrolledAt: now })))
      .onConflict((oc) => oc.columns(["mockTestId", "studentId"]).doNothing())
      .returning("mockTestId")
      .execute();
    if (added.length > 0) {
      await trx
        .updateTable("mockTests")
        .set({ studentsEnrolled: sql`students_enrolled + 1` })
        .where("id", "in", added.map((row) => row.mockTestId))
        .execute();
    }
  }

  if (courseIds.length > 0) {
    await trx
      .insertInto("courseEnrollments")
      .values(courseIds.map((courseId) => ({ studentId: userId, courseId, enrolledAt: now })))
      .onConflict((oc) => oc.columns(["studentId", "courseId"]).doNothing())
      .execute();
  }

  if (productIds.length > 0) {
    const added = await trx
      .insertInto("digitalProductPurchases")
      .values(productIds.map((productId) => ({ studentId: userId, productId, orderId, purchasedAt: now })))
      .onConflict((oc) => oc.columns(["studentId", "productId"]).doNothing())
      .returning("productId")
      .execute();
    if (added.length > 0) {
      await trx
        .updateTable("digitalProducts")
        .set({ totalPurchases: sql`COALESCE(total_purchases, 0) + 1` })
        .where("id", "in", added.map((row) => row.productId))
        .execute();
    }
  }
}

/** grantFreeOrderItems for a Testkart cart order, which also takes the items out of the cart. */
export async function grantFreeCartOrder(
  trx: Transaction<DB>,
  args: { userId: number; orderId: number; lines: CartLine[] }
): Promise<void> {
  await grantFreeOrderItems(trx, args);
  await clearPaidCart(trx, args.userId, args.orderId);
}

/**
 * The app's answer for a completed zero-total order. App builds up to 5.8.0 do not know "free" and
 * post these as PayU form fields to payuUrl, so payuUrl is our own page, which sends the app to its
 * payment success link (endpoints/payment/free-order/return_POST).
 */
export function freeCartOrderResponse(orderId: number, txnid: string): FreeCartOrder {
  const returnUrl = `https://testkart.in/_api/payment/free-order/return?orderId=${orderId}`;
  return {
    gateway: "free",
    orderId,
    key: "",
    txnid,
    amount: "0.00",
    productinfo: "",
    firstname: "",
    email: "",
    phone: "",
    surl: returnUrl,
    furl: returnUrl,
    hash: "",
    payuUrl: returnUrl,
  };
}