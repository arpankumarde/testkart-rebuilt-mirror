import superjson from "superjson";
import { ZodError } from "zod";
import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { cartCourseEffectivePriceSql, cartProductEffectivePriceSql, cartTestDiscountPriceSql, cartTestPriceSql } from "../../helpers/accessPlansServer";
import { checkoutLines } from "../../helpers/cartCouponStackServer";
import { buildCartQuote } from "../../helpers/cartQuoteServer";
import { bundleStackLines, loadCartBundles } from "../../helpers/cartBundleServer";
import { schema, type OutputType } from "./quote_POST.schema";

/** Prices the signed-in student's saved cart; see helpers/cartQuoteServer. Visitors use cart/guest. */
export async function handle(request: Request) {
  try {
    const { user } = await getServerUserSession(request);
    const input = schema.parse(superjson.parse(await request.text()));

    const cartItems = await db
      .selectFrom("cartItems")
      .leftJoin("mockTests", "cartItems.mockTestId", "mockTests.id")
      .leftJoin("courses", "cartItems.courseId", "courses.id")
      .leftJoin("digitalProducts", "cartItems.digitalProductId", "digitalProducts.id")
      .leftJoin("accessPlans as cartPlan", "cartPlan.id", "cartItems.accessPlanId")
      .where("cartItems.userId", "=", user.id)
      .where("cartItems.bundleId", "is", null)
      .select([
        "cartItems.mockTestId",
        "cartItems.courseId",
        "cartItems.digitalProductId",
        cartTestPriceSql.as("testPrice"),
        cartTestDiscountPriceSql.as("testDiscountPrice"),
        "mockTests.teacherId as testTeacherId",
        cartCourseEffectivePriceSql.as("coursePrice"),
        "courses.teacherId as courseTeacherId",
        cartProductEffectivePriceSql.as("digitalProductPrice"),
        "digitalProducts.teacherId as digitalProductTeacherId",
      ])
      .execute();
    const bundles = input.bundles ? await loadCartBundles(db, user.id) : [];

    const output: OutputType = await buildCartQuote({
      userId: user.id,
      lines: [...checkoutLines(cartItems), ...bundleStackLines(bundles)],
      chosen: input.promoCodeId ? { promoCodeId: input.promoCodeId } : input.code ? { code: input.code } : null,
    });
    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("Failed to price cart coupons:", error);
    if (error instanceof ZodError) {
      return new Response(superjson.stringify({ error: "Invalid input" }), { status: 400 });
    }
    const message = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: message }), { status: 500 });
  }
}