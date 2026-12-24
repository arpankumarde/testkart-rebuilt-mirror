import { createHash } from "crypto";
import { sql } from "kysely";
import { nanoid } from "nanoid";
import superjson from "superjson";
import { PAYU_MODE } from "../../helpers/_publicConfigs";
import { orderCouponColumns, orderItemDiscount, recordCouponUsages } from "../../helpers/cartCouponStackServer";
import { checkoutGatewayFor, openCheckoutCashfreeSession, pendingOrderGatewayColumns } from "../../helpers/checkoutGateway";
import { completeBundleEnrollment } from "../../helpers/completeBundleEnrollment";
import { db } from "../../helpers/db";
import { ensureOrderCompletionSideEffects } from "../../helpers/ensureOrderCompletionSideEffects";
import {
  getFixedPriceEducationMarketplaceFee,
  getOrdinaryEducationBundleMarketplaceFee,
  getOrdinaryTestSeriesMarketplaceFee,
} from "../../helpers/fixedPriceEducationMarketplaceFee";
import { grantFreeOrderItems } from "../../helpers/freeCartOrder";
import { getOrderAttribution } from "../../helpers/getOrderAttribution";
import { getTeacherPlatformFee } from "../../helpers/getTeacherPlatformFee";
import { getOrderClientInfo, getOrderStore } from "../../helpers/orderClientInfo";
import { getOwnWebsiteFee } from "../../helpers/ownWebsiteFee";
import { recordFunnelEvent } from "../../helpers/recordFunnelEvent";
import { sanitizePayuText } from "../../helpers/sanitizePayuText";
import { storeBasketProblem, storeLineKey } from "../../helpers/storeCheckoutPricing";
import { loadStoreItems, priceStoreCheckout, requireStoreStudent } from "../../helpers/storeCheckoutServer";
import { storeErrorResponse, storeJson, StoreRefusal } from "../../helpers/teacherStore";
import { schema, type OutputType } from "./checkout_POST.schema";

/*
 * Starts a payment on a teacher's TeachApp store: the store's own cart, or one item. The student's
 * Testkart cart is neither read nor changed, and the payment endpoints leave it alone for an order with
 * a store_id. Only the store teacher's codes and offers apply (helpers/storeCheckoutPricing); Tcoins,
 * cashback and affiliate credit are Testkart's and are not given here. The fee is the teacher's own
 * website rate where they have one, else the marketplace fee.
 */
export async function handle(request: Request) {
  try {
    const { user, store } = await requireStoreStudent(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const basketProblem = storeBasketProblem(input.items);
    if (basketProblem) throw new StoreRefusal(basketProblem, 400);

    const key = process.env.PAYU_MERCHANT_KEY;
    const salt = process.env.PAYU_MERCHANT_SALT;
    if (!key || !salt) throw new Error("PayU merchant key or salt is not configured.");
    const gateway = await checkoutGatewayFor(request);

    const order = await db.transaction().execute(async (trx) => {
      // Only this store's unfinished checkouts are replaced; one open on Testkart or another store stays,
      // and so do live class orders (1:1, package renewals and live courses), which have their own checkouts.
      await trx
        .updateTable("orders")
        .set({ status: "cancelled" })
        .where("userId", "=", user.id)
        .where("storeId", "=", store.id)
        .where("status", "=", "pending")
        .where("liveHoldUntil", "is", null)
        .where((eb) => eb.or([eb("paymentTransactionId", "is", null), eb("paymentTransactionId", "not like", "lc-%")]))
        .execute();

      const items = await loadStoreItems(trx, { store, userId: user.id, items: input.items });
      const blocked = items.find((item) => item.problem !== null);
      if (blocked) throw new StoreRefusal(blocked.title ? `${blocked.title}: ${blocked.problem}` : blocked.problem!, 409);

      const priced = await priceStoreCheckout(trx, { store, userId: user.id, items, code: input.code || null });
      if (priced.payable > input.expectedTotal + 0.009) {
        throw new StoreRefusal("The price has changed. Check the new total and try again.", 409);
      }

      const bundle = items[0].kind === "bundle" ? items[0] : null;
      const live = items[0].kind === "live" ? items[0] : null;
      const isFree = priced.payable <= 0;
      const txnid = live ? `live-test-${live.id}-${nanoid(12)}` : `testkart-${nanoid(12)}`;
      const websiteFee = await getOwnWebsiteFee(store.teacherId, trx);
      const bundleColumns = bundle
        ? {
            bundleId: bundle.id,
            bundleAccessPlanId: bundle.planId,
            bundleAccessMonths: bundle.accessMonths,
            platformFeePercentage: (websiteFee ?? await getOrdinaryEducationBundleMarketplaceFee(bundle.id, store.teacherId, trx)).toFixed(2),
          }
        : {};

      const { id: orderId } = await trx
        .insertInto("orders")
        .values({
          userId: user.id,
          ...getOrderClientInfo(request),
          ...getOrderStore(request),
          ...getOrderAttribution(request),
          ...bundleColumns,
          ...orderCouponColumns(priced),
          totalAmount: priced.payable.toFixed(2),
          status: isFree ? "completed" : "pending",
          ...(isFree ? { paymentMethod: "free", paymentTransactionId: null, gatewayEnv: null } : pendingOrderGatewayColumns(gateway, txnid)),
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      if (bundle) {
        if (isFree) await completeBundleEnrollment(trx, bundle.id, user.id, orderId);
      } else {
        const rows = [];
        for (const item of items) {
          const fee =
            websiteFee ??
            (item.kind === "live"
              ? await getTeacherPlatformFee(store.teacherId, trx)
              : item.kind === "test"
                ? await getOrdinaryTestSeriesMarketplaceFee(item.id, store.teacherId, trx)
                : await getFixedPriceEducationMarketplaceFee(item.kind === "course" ? "course" : "digital_product", store.teacherId, trx));
          rows.push({
            orderId,
            mockTestId: item.mockTestId,
            courseId: item.kind === "course" ? item.id : null,
            digitalProductId: item.kind === "notes" ? item.id : null,
            priceAtPurchase: item.price.toFixed(2),
            accessPlanId: item.planId,
            accessMonths: item.accessMonths,
            ...(live
              ? { discountAmount: priced.discountAmount.toFixed(2), autoDiscountAmount: "0.00" }
              : orderItemDiscount(priced, storeLineKey(item))),
            platformFeePercentage: fee.toFixed(2),
          });
        }
        await trx.insertInto("orderItems").values(rows).execute();
        if (isFree) await grantFreeOrderItems(trx, { userId: user.id, orderId, lines: rows });
      }
      if (live && isFree) {
        await trx.insertInto("liveTestEnrollments").values({ studentId: user.id, liveTestId: live.id, paymentOrderId: orderId }).execute();
        await trx.updateTable("liveTests").set({ enrolledCount: sql`enrolled_count + 1` }).where("id", "=", live.id).execute();
      }
      await recordCouponUsages(trx, priced, user.id, orderId);

      return {
        id: orderId,
        txnid,
        isFree,
        amount: priced.payable.toFixed(2),
        title: items.map((item) => item.title).join(", ").substring(0, 100),
        entityType: bundle ? "bundle" : live ? "live_test" : null,
        entityId: (bundle ?? live)?.id ?? null,
      };
    });

    await recordFunnelEvent({
      event: "checkout_started",
      request,
      userId: user.id,
      orderId: order.id,
      entityType: order.entityType,
      entityId: order.entityId,
      amount: order.amount,
      props: { path: "store", gateway: order.isFree ? "free" : gateway },
    });

    if (order.isFree) {
      // The items are already granted above; this adds access end dates, the follow and the receipt.
      await ensureOrderCompletionSideEffects(order.id).catch((error) => {
        console.error(`Failed to run side effects for free store order ${order.id}:`, error);
      });
      return storeJson({ gateway: "free", orderId: order.id } satisfies OutputType);
    }

    if (gateway === "cashfree") {
      const cashfree = await openCheckoutCashfreeSession({
        orderId: order.id,
        cashfreeOrderId: order.txnid,
        amount: Number(order.amount),
        user,
        note: "Testkart order",
      });
      return storeJson({ gateway: "cashfree", orderId: order.id, amount: order.amount, cashfree } satisfies OutputType);
    }

    const productinfo = sanitizePayuText(order.title).trim();
    const firstname = sanitizePayuText(user.displayName || "Student");
    const email = user.email ?? `${user.mobileNumber}@mail.testkart.in`;
    const hash = createHash("sha512")
      .update(`${key}|${order.txnid}|${order.amount}|${productinfo}|${firstname}|${email}|||||||||||${salt}`)
      .digest("hex");
    return storeJson({
      key,
      txnid: order.txnid,
      amount: order.amount,
      productinfo,
      firstname,
      email,
      phone: user.mobileNumber || "9999999999",
      surl: "https://testkart.in/_api/payment/payu/callback",
      furl: "https://testkart.in/_api/payment/payu/callback",
      hash,
      payuUrl: PAYU_MODE !== "production" ? "https://test.payu.in/_payment" : "https://secure.payu.in/_payment",
    } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}