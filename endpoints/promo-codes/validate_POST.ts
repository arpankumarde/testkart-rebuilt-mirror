import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import { SPIN_COUPON_NEEDS_SIGN_IN, VISITOR_ID } from "../../helpers/cartQuoteServer";
import { schema, OutputType } from "./validate_POST.schema";
import superjson from "superjson";
import { ZodError } from "zod";
import { promoCodeCoversTeacher } from "../../helpers/promoCodeEligibility";
import { countPromoCodeUses } from "../../helpers/promoCodeUsage";
import { getSpinCouponRuleOrThrow } from "../../helpers/spinWinServer";
import { computeSpinDiscount, type SpinLineType } from "../../helpers/spinWinRules";

type ItemWithType = {
  id: number;
  type: "course" | "test" | "live_test" | "bundle" | "digital_product";
  price: number;
};

const SPIN_LINE_TYPE: Record<ItemWithType["type"], SpinLineType> = {
  course: "course",
  test: "test",
  live_test: "live_test",
  bundle: "bundle",
  digital_product: "digitalProduct",
};

/**
 * Someone signed out on the website can preview a code; checkout checks it
 * again for their account. A request that carries a bearer token (the mobile
 * app) must still be signed in, so an expired app session is reported.
 */
async function buyerId(request: Request): Promise<number> {
  try {
    return (await getServerUserSession(request)).user.id;
  } catch (error) {
    if (error instanceof NotAuthenticatedError && !request.headers.get("authorization")) return VISITOR_ID;
    throw error;
  }
}

export async function handle(request: Request): Promise<Response> {
  try {
    const userId = await buyerId(request);
    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    const { code, totalAmount } = input;

    // Convert old format to new format for internal processing
    let items: ItemWithType[] = [];
    if (input.items) {
      items = input.items;
    } else if (input.itemType && input.itemIds) {
      // For backward compatibility: distribute totalAmount equally across items
      const pricePerItem = totalAmount / input.itemIds.length;
      items = input.itemIds.map(id => ({ id, type: input.itemType!, price: pricePerItem }));
    }

    console.log("[Promo Validation] Input items:", items.map(item => ({
      id: item.id,
      type: item.type,
      price: item.price
    })));

    const promoCode = await db
      .selectFrom("promoCodes")
      .selectAll()
      .where("code", "=", code)
      .executeTakeFirst();

    if (!promoCode) {
      return new Response(
        superjson.stringify({
          valid: false,
          message: "Invalid promo code.",
        } satisfies OutputType),
        { status: 200 }
      );
    }

    if (!promoCode.isActive) {
      return new Response(
        superjson.stringify({
          valid: false,
          message: "This promo code is no longer active.",
        } satisfies OutputType),
        { status: 200 }
      );
    }

    const now = new Date();
    if (promoCode.validFrom > now || (promoCode.validUntil && promoCode.validUntil < now)) {
      return new Response(
        superjson.stringify({
          valid: false,
          message: "This promo code is not valid at this time.",
        } satisfies OutputType),
        { status: 200 }
      );
    }

    // Spin & Win coupons carry their own owner and single-use checks, which also treat a pending
    // checkout as retryable, so the generic usage limits below are skipped for them.
    let spinRule;
    try {
      spinRule = await getSpinCouponRuleOrThrow(db, promoCode.id, userId, { ignorePending: true });
    } catch (error) {
      return new Response(
        superjson.stringify({
          valid: false,
          message:
            userId === VISITOR_ID
              ? SPIN_COUPON_NEEDS_SIGN_IN
              : error instanceof Error
                ? error.message
                : "This coupon cannot be used.",
        } satisfies OutputType),
        { status: 200 }
      );
    }

    if (!spinRule && promoCode.usageLimit !== null && (await countPromoCodeUses(db, promoCode.id)) >= promoCode.usageLimit) {
      return new Response(
        superjson.stringify({
          valid: false,
          message: "This promo code has reached its usage limit.",
        } satisfies OutputType),
        { status: 200 }
      );
    }

    if (!spinRule && promoCode.perUserLimit !== null) {
      if ((await countPromoCodeUses(db, promoCode.id, userId)) >= promoCode.perUserLimit) {
        return new Response(
          superjson.stringify({
            valid: false,
            message: "You have already used this promo code the maximum number of times.",
          } satisfies OutputType),
          { status: 200 }
        );
      }
    }

    // A preview only: checkout recomputes the discount from server-side prices.
    if (spinRule) {
      const lines = items.map((item) => ({ type: SPIN_LINE_TYPE[item.type], id: item.id, price: item.price }));
      const result = computeSpinDiscount(spinRule, lines);
      const isEligible = (item: ItemWithType) =>
        result.eligible.some((line) => line.id === item.id && line.type === SPIN_LINE_TYPE[item.type]);
      const eligibleItemIds = items.filter(isEligible).map((i) => i.id);
      const ineligibleItemIds = items.filter((i) => !isEligible(i)).map((i) => i.id);
      return new Response(
        superjson.stringify(
          (result.ok
            ? {
                valid: true,
                discountAmount: result.discount,
                eligibleItemIds,
                ineligibleItemIds,
                promoCodeId: promoCode.id,
                message: "Spin & Win coupon applied!",
                discountBreakdown:
                  eligibleItemIds.length === items.length
                    ? `Applied to all ${items.length} items in cart`
                    : `Applied to ${eligibleItemIds.length} out of ${items.length} items in cart`,
              }
            : { valid: false, eligibleItemIds, ineligibleItemIds, message: result.message }) satisfies OutputType
        ),
        { status: 200 }
      );
    }

    // Fetch teacher IDs for all items
    const eligibleItems: ItemWithType[] = [];
    const ineligibleItems: ItemWithType[] = [];

    const appliesToMapping = {
      course: "courses",
      test: "tests",
      live_test: "live_tests",
      bundle: "bundles",
      digital_product: "digital_products",
    };

    for (const item of items) {
      let teacherId: number | null = null;

      // Fetch teacherId based on item type
      if (item.type === "course") {
        const course = await db
          .selectFrom("courses")
          .select("teacherId")
          .where("id", "=", item.id)
          .executeTakeFirst();
        teacherId = course?.teacherId ?? null;
      } else if (item.type === "test") {
        const mockTest = await db
          .selectFrom("mockTests")
          .select("teacherId")
          .where("id", "=", item.id)
          .executeTakeFirst();
        teacherId = mockTest?.teacherId ?? null;
      } else if (item.type === "live_test") {
        const liveTest = await db
          .selectFrom("liveTests")
          .select("teacherId")
          .where("id", "=", item.id)
          .executeTakeFirst();
        teacherId = liveTest?.teacherId ?? null;
      } else if (item.type === "bundle") {
        const courseBundle = await db
          .selectFrom("courseBundles")
          .select("teacherId")
          .where("id", "=", item.id)
          .executeTakeFirst();
        teacherId = courseBundle?.teacherId ?? null;
      } else if (item.type === "digital_product") {
        const digitalProduct = await db
          .selectFrom("digitalProducts")
          .select("teacherId")
          .where("id", "=", item.id)
          .executeTakeFirst();
        teacherId = digitalProduct?.teacherId ?? null;
      }

      // Check eligibility criteria
      let isEligible = true;

      // 1. Check teacher ownership
      if (!promoCodeCoversTeacher(promoCode.createdByTeacherId, teacherId)) {
        isEligible = false;
      }

      // 2. Check appliesTo filter
      const dbAppliesTo = appliesToMapping[item.type];
      if (promoCode.appliesTo !== "all" && promoCode.appliesTo !== dbAppliesTo) {
        isEligible = false;
      }

      // 3. Check targetItemIds if specified
      if (promoCode.targetItemIds && promoCode.targetItemIds.length > 0) {
        if (!promoCode.targetItemIds.includes(item.id)) {
          isEligible = false;
        }
      }

      if (isEligible) {
        eligibleItems.push(item);
      } else {
        ineligibleItems.push(item);
      }
    }

    console.log("[Promo Validation] Eligible items:", eligibleItems.map(item => ({
      id: item.id,
      type: item.type,
      price: item.price
    })));
    console.log("[Promo Validation] Ineligible items:", ineligibleItems.map(item => ({
      id: item.id,
      type: item.type,
      price: item.price
    })));

    // If no items are eligible
    if (eligibleItems.length === 0) {
      return new Response(
        superjson.stringify({
          valid: false,
          eligibleItemIds: [],
          ineligibleItemIds: ineligibleItems.map(i => i.id),
          message: "This promo code is not valid for any items in your cart.",
          discountBreakdown: "Applied to 0 out of " + items.length + " items in cart",
        } satisfies OutputType),
        { status: 200 }
      );
    }

    // Calculate eligible items total by summing actual prices
    const eligibleAmount = eligibleItems.reduce((sum, item) => sum + item.price, 0);

    console.log("[Promo Validation] Eligible amount:", eligibleAmount);

    // Check minimum purchase amount on eligible items only
    if (promoCode.minPurchaseAmount !== null && eligibleAmount < parseFloat(promoCode.minPurchaseAmount)) {
      return new Response(
        superjson.stringify({
          valid: false,
          eligibleItemIds: eligibleItems.map(i => i.id),
          ineligibleItemIds: ineligibleItems.map(i => i.id),
          message: `A minimum purchase of ₹${promoCode.minPurchaseAmount} is required for eligible items.`,
          discountBreakdown: `Applied to ${eligibleItems.length} out of ${items.length} items, but minimum purchase not met`,
        } satisfies OutputType),
        { status: 200 }
      );
    }

    // Calculate discount on eligible items only
    let discountAmount = 0;
    if (promoCode.discountType === "fixed") {
      discountAmount = parseFloat(promoCode.discountValue);
    } else if (promoCode.discountType === "percentage") {
      discountAmount = (eligibleAmount * parseFloat(promoCode.discountValue)) / 100;
      if (promoCode.maxDiscountAmount !== null) {
        discountAmount = Math.min(discountAmount, parseFloat(promoCode.maxDiscountAmount));
      }
    }

    discountAmount = Math.min(discountAmount, eligibleAmount);
    discountAmount = Math.round(discountAmount * 100) / 100; // Round to 2 decimal places

    console.log("[Promo Validation] Final discount calculation:", {
      promoCodeType: promoCode.discountType,
      discountValue: promoCode.discountValue,
      maxDiscountAmount: promoCode.maxDiscountAmount,
      calculatedDiscount: discountAmount,
      eligibleAmount: eligibleAmount
    });

    const discountBreakdown = eligibleItems.length === items.length
      ? `Applied to all ${items.length} items in cart`
      : `Applied to ${eligibleItems.length} out of ${items.length} items in cart`;

    return new Response(
      superjson.stringify({
        valid: true,
        discountAmount,
        eligibleItemIds: eligibleItems.map(i => i.id),
        ineligibleItemIds: ineligibleItems.map(i => i.id),
        promoCodeId: promoCode.id,
        message: "Promo code applied successfully!",
        discountBreakdown,
      } satisfies OutputType),
      { status: 200 }
    );
  } catch (error) {
    console.error("Promo code validation error:", error);
    if (error instanceof ZodError) {
      return new Response(superjson.stringify({ error: "Invalid input", details: error.issues }), { status: 400 });
    }
    const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: "Failed to validate promo code", details: errorMessage }), { status: 500 });
  }
}