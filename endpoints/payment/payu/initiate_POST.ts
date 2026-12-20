import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { isStudentAccount, STUDENT_ACCOUNT_REQUIRED } from "../../../helpers/studentAccountRequired";
import { schema, OutputType } from "./initiate_POST.schema";
import superjson from "superjson";
import { nanoid } from "nanoid";
import { createHash } from "crypto";
import { PAYU_MODE } from "../../../helpers/_publicConfigs";
import { sql } from "kysely";
import { getTeacherPlatformFee, DEFAULT_TEACHER_PLATFORM_FEE } from "../../../helpers/getTeacherPlatformFee";
import { createFixedPriceEducationFeeLookup, getOrdinaryTestSeriesMarketplaceFee } from "../../../helpers/fixedPriceEducationMarketplaceFee";
import { fixedPriceEducationKind } from "../../../helpers/fixedPriceEducationFeeScope";
import {
  cartAccessMonthsSql,
  cartCourseEffectivePriceSql,
  cartProductEffectivePriceSql,
  cartTestDiscountPriceSql,
  cartTestPriceSql,
} from "../../../helpers/accessPlansServer";
import { planTcoinsForOrder } from "../../../helpers/tcoins";
import { ONE_OFFER_MESSAGE } from "../../../helpers/tcoinsMath";
import { getOrderClientInfo, getOrderStore } from "../../../helpers/orderClientInfo";
import { verifyTeachAppCall } from "../../../helpers/teachAppSignature";
import { getOrderAttribution } from "../../../helpers/getOrderAttribution";
import { affiliateOrderVisit } from "../../../helpers/affiliateOrderVisit";
import { recordFunnelEvent } from "../../../helpers/recordFunnelEvent";
import { assertAutoOffersUnchanged } from "../../../helpers/courseCouponOffersServer";
import {
  cartRowKey,
  checkoutLines,
  orderCouponColumns,
  orderItemDiscount,
  priceCartForCheckout,
  recordCouponUsages,
} from "../../../helpers/cartCouponStackServer";
import { recordSpinRedemption } from "../../../helpers/spinWinServer";
import { checkoutGatewayFor, openCheckoutCashfreeSession, pendingOrderGatewayColumns } from "../../../helpers/checkoutGateway";
import { freeCartOrderResponse, grantFreeCartOrder } from "../../../helpers/freeCartOrder";
import { ensureOrderCompletionSideEffects } from "../../../helpers/ensureOrderCompletionSideEffects";

export async function handle(request: Request) {
  try {
    // Always use production domain for PayU callback URLs
    const baseUrl = "https://testkart.in";
    // A TeachApp store call carries the student's address and device; verify it before reading the body.
    await verifyTeachAppCall(request);
    const { user } = await getServerUserSession(request);
    if (!isStudentAccount(user)) {
      return new Response(superjson.stringify({ error: STUDENT_ACCOUNT_REQUIRED }), { status: 403 });
    }
    const body = superjson.parse(await request.text());
    const input = schema.parse(body);
    if (input.promoCodeId && input.useTcoins) {
      return new Response(
        superjson.stringify({ error: "Failed to initiate payment.", details: ONE_OFFER_MESSAGE }),
        { status: 400 }
      );
    }

    const PAYU_MERCHANT_KEY = process.env.PAYU_MERCHANT_KEY;
    const PAYU_MERCHANT_SALT = process.env.PAYU_MERCHANT_SALT;

    if (!PAYU_MERCHANT_KEY || !PAYU_MERCHANT_SALT) {
      console.error("PayU merchant key or salt is not configured.");
      throw new Error("Payment gateway is not configured.");
    }

    // Cashfree only for app builds that support it (helpers/checkoutGateway).
    const gateway = await checkoutGatewayFor(request);

    let createdOrderId: number | null = null;
    const orderId = await db.transaction().execute(async (trx): Promise<OutputType> => {
      // Cancel any existing pending orders for this user before creating a new one.
      // This prevents accumulation of multiple pending orders when users retry payments.
      // Each payment attempt gets a fresh transaction ID, so old pending orders are no longer valid.
      // We use "cancelled" status (not "failed") to distinguish user-initiated retries from payment failures.
      await trx
        .updateTable("orders")
        .set({ status: "cancelled" })
        .where("userId", "=", user.id)
        .where("status", "=", "pending")
        .execute();

      const cartItems = await trx
        .selectFrom("cartItems")
        .leftJoin("mockTests", "cartItems.mockTestId", "mockTests.id")
        .leftJoin("courses", "cartItems.courseId", "courses.id")
        .leftJoin("digitalProducts", "cartItems.digitalProductId", "digitalProducts.id")
        .leftJoin("accessPlans as cartPlan", "cartPlan.id", "cartItems.accessPlanId")
        .where("cartItems.userId", "=", user.id)
        // The app does not show bundles, so they are not charged here and stay in the cart.
        .where("cartItems.bundleId", "is", null)
        .select([
          "cartItems.id as cartItemId",
          "cartItems.mockTestId",
          "cartItems.courseId",
          "cartItems.digitalProductId",
          "cartPlan.id as accessPlanId",
          cartAccessMonthsSql.as("accessMonths"),
          "mockTests.title as testTitle",
          cartTestPriceSql.as("testPrice"),
          cartTestDiscountPriceSql.as("testDiscountPrice"),
          "mockTests.teacherId as testTeacherId",
          "courses.title as courseTitle",
          // Effective price of the chosen access plan: the discounted price when valid, else the list price.
          cartCourseEffectivePriceSql.as("coursePrice"),
          "courses.teacherId as courseTeacherId",
          "digitalProducts.title as digitalProductTitle",
          cartProductEffectivePriceSql.as("digitalProductPrice"),
          "digitalProducts.teacherId as digitalProductTeacherId",
        ])
        .execute();

      if (cartItems.length === 0) {
        throw new Error("Your cart is empty.");
      }
      // Calculate total amount for all item types
      const totalAmount = cartItems.reduce((sum, item) => {
        if (item.mockTestId) {
          return sum + parseFloat(item.testDiscountPrice || item.testPrice!);
        } else if (item.courseId) {
          return sum + parseFloat(item.coursePrice!);
        } else if (item.digitalProductId) {
          return sum + parseFloat(item.digitalProductPrice!);
        }
        return sum;
      }, 0);

      // Teacher offers apply by themselves; the chosen coupon (if any) is priced on what is left.
      const { stack, spinApplied } = await priceCartForCheckout(trx, {
        userId: user.id,
        lines: checkoutLines(cartItems),
        chosen: input.promoCodeId ? { promoCodeId: input.promoCodeId } : null,
        useTcoins: input.useTcoins ?? false,
      });
      if (!input.useTcoins) {
        assertAutoOffersUnchanged(input.autoPromoCodeIds ?? (input.autoPromoCodeId ? [input.autoPromoCodeId] : []), stack.autoOffers);
      }
      const coupons = orderCouponColumns(stack);
      const discountAmount = stack.discountAmount;
      let finalAmount = Math.max(0, totalAmount - discountAmount);

      const tcoins = await planTcoinsForOrder(trx, {
        userId: user.id,
        orderValue: totalAmount,
        amountBeforeTcoins: Math.max(0, finalAmount),
        useTcoins: input.useTcoins ?? false,
        hasCoupon: coupons.promoCodeId !== null,
      });
      finalAmount = tcoins.amountToPay;

      // Neither gateway takes a zero amount, so a fully discounted cart is completed here.
      const isFree = Number(finalAmount.toFixed(2)) <= 0;

      // Generate product info from all item types
      const productInfo = cartItems
        .map((item) => {
          if (item.mockTestId) return item.testTitle;
          if (item.courseId) return item.courseTitle;
          if (item.digitalProductId) return item.digitalProductTitle;
          return "";
        })
        .filter(Boolean)
        .join(", ")
        .substring(0, 100);

      const txnid = `testkart-${nanoid(12)}`;
      const gatewayColumns = isFree
        ? { paymentMethod: "free", paymentTransactionId: null, gatewayEnv: null }
        : pendingOrderGatewayColumns(gateway, txnid);

      const newOrder = await trx
        .insertInto("orders")
        .values({
          userId: user.id,
          ...getOrderClientInfo(request),
          ...getOrderStore(request),
          ...getOrderAttribution(request),
          ...(await affiliateOrderVisit(request,user.id,trx)),
          totalAmount: finalAmount.toFixed(2),
          ...coupons,
          status: isFree ? "completed" : "pending",
          ...gatewayColumns,
          tcoinsRedeemed: tcoins.tcoinsRedeemed,
          tcoinsCashback: tcoins.tcoinsCashback,
          tcoinsCashbackExpiresAt: tcoins.tcoinsCashbackExpiresAt,
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      createdOrderId = newOrder.id;

      // Cache platform fee per teacherId to avoid redundant DB queries
      const platformFeeCache = new Map<number, number>();
      const educationFee = createFixedPriceEducationFeeLookup(trx);
      const getOrFetchFee = async (teacherId: number): Promise<number> => {
        if (platformFeeCache.has(teacherId)) {
          return platformFeeCache.get(teacherId)!;
        }
        const fee = await getTeacherPlatformFee(teacherId, trx);
        platformFeeCache.set(teacherId, fee);
        return fee;
      };

      const orderItems = await Promise.all(cartItems.map(async (item) => {
        let itemPrice = 0;
        if (item.mockTestId) {
          itemPrice = parseFloat(item.testDiscountPrice || item.testPrice!);
        } else if (item.courseId) {
          itemPrice = parseFloat(item.coursePrice!);
        } else if (item.digitalProductId) {
          itemPrice = parseFloat(item.digitalProductPrice!);
        }

        const discount = orderItemDiscount(stack, cartRowKey(item));

        // Determine teacherId for this item and look up platform fee
        let platformFeePercentage = DEFAULT_TEACHER_PLATFORM_FEE;
        if (item.mockTestId && item.testTeacherId) {
          platformFeePercentage = await getOrdinaryTestSeriesMarketplaceFee(item.mockTestId, item.testTeacherId, trx);
        } else if (item.courseId && item.courseTeacherId) {
          platformFeePercentage = fixedPriceEducationKind(item) === "course" ? await educationFee("course", item.courseTeacherId) : await getOrFetchFee(item.courseTeacherId);
        } else if (item.digitalProductId && item.digitalProductTeacherId) {
          platformFeePercentage = fixedPriceEducationKind(item) === "digital_product" ? await educationFee("digital_product", item.digitalProductTeacherId) : await getOrFetchFee(item.digitalProductTeacherId);
        }

        return {
          orderId: newOrder.id,
          mockTestId: item.mockTestId ?? null,
          courseId: item.courseId ?? null,
          digitalProductId: item.digitalProductId ?? null,
          priceAtPurchase: itemPrice.toFixed(2),
          accessPlanId: item.accessPlanId,
          accessMonths: item.accessMonths,
          ...discount,
          platformFeePercentage: platformFeePercentage.toFixed(2),
        };
      }));

      await trx.insertInto("orderItems").values(orderItems).execute();

      // Validation: Ensure sum of all item discounts equals the order-level discount
      const totalItemDiscounts = orderItems.reduce((sum, item) => sum + parseFloat(item.discountAmount), 0);
      const discountDifference = Math.abs(totalItemDiscounts - discountAmount);
      if (discountDifference > 0.01) {
        console.warn(`Discount distribution mismatch: order total ${discountAmount.toFixed(2)} vs items total ${totalItemDiscounts.toFixed(2)}`);
      }

      await recordCouponUsages(trx, stack, user.id, newOrder.id);

      if (spinApplied) {
        await recordSpinRedemption(trx, spinApplied, { id: newOrder.id, userId: user.id, finalAmount, paymentMethod: gatewayColumns.paymentMethod });
      }

      if (isFree) {
        await grantFreeCartOrder(trx, { userId: user.id, orderId: newOrder.id, lines: cartItems });
        return freeCartOrderResponse(newOrder.id, txnid);
      }

      const amount = finalAmount.toFixed(2);
      if (gateway === "cashfree") {
        // The session is opened after commit; paymentSessionId is filled in there.
        return {
          gateway: "cashfree" as const,
          orderId: newOrder.id,
          amount,
          cashfree: { orderId: newOrder.id, cashfreeOrderId: txnid, paymentSessionId: "", mode: "production" as const },
        };
      }
      // Normalize email once and reuse for both hash and form to avoid mismatch
      const email = user.email ?? `${user.mobileNumber}@mail.testkart.in`;
      // Sanitize firstname and productInfo: remove pipe characters as PayU uses | as delimiter
      const firstname = (user.displayName || "Student").replace(/\|/g, " ");
      const sanitizedProductInfo = productInfo.replace(/\|/g, " ");

      // udf1 carries the deep link URL for mobile app payment flow (same pattern as OAuth callback)
      const udf1 = input.deepLinkUrl ?? "";

      console.log(`PayU hash fields - key: ${PAYU_MERCHANT_KEY}, txnid: ${txnid}, amount: ${amount}, productinfo: "${sanitizedProductInfo}", udf1: "${udf1}"`);

      const hashString = `${PAYU_MERCHANT_KEY}|${txnid}|${amount}|${sanitizedProductInfo}|${firstname}|${email}|${udf1}||||||||||${PAYU_MERCHANT_SALT}`;
      const hash = createHash("sha512").update(hashString).digest("hex");

      const payuUrl =
        PAYU_MODE !== "production"
          ? "https://test.payu.in/_payment"
          : "https://secure.payu.in/_payment";

      const responsePayload: OutputType = {
        key: PAYU_MERCHANT_KEY,
        txnid,
        amount,
        productinfo: sanitizedProductInfo,
        firstname,
        email,
        phone: user.mobileNumber || "9999999999",
        surl: `https://testkart.in/_api/payment/payu/callback`,
        furl: `https://testkart.in/_api/payment/payu/callback`,
        hash,
        payuUrl,
        ...(udf1 ? { udf1 } : {}),
      };

      return responsePayload;
    });

    if (createdOrderId !== null) {
      await recordFunnelEvent({ event: "checkout_started", request, userId: user.id, orderId: createdOrderId, amount: orderId.amount, props: { path: "cart_app", gateway: orderId.gateway === "free" ? "free" : gateway } });
    }
    if (orderId.gateway === "free") {
      await ensureOrderCompletionSideEffects(orderId.orderId).catch((error) => {
        console.error(`Failed to run side effects for free order ${orderId.orderId}:`, error);
      });
      return new Response(superjson.stringify(orderId));
    }
    if (orderId.gateway === "cashfree") {
      const cashfree = await openCheckoutCashfreeSession({
        orderId: orderId.orderId,
        cashfreeOrderId: orderId.cashfree.cashfreeOrderId,
        amount: Number(orderId.amount),
        user,
        note: "Testkart order",
      });
      return new Response(superjson.stringify({ ...orderId, cashfree } satisfies OutputType));
    }
    return new Response(superjson.stringify(orderId));
  } catch (error) {
    console.error("Failed to initiate payment:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(
      superjson.stringify({
        error: "Failed to initiate payment.",
        details: errorMessage,
      }),
      { status: 500 }
    );
  }
}
