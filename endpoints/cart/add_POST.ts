import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { AccessPlanError, alreadyOwnedMessage, loadAccessState, resolveAccessPlan } from "../../helpers/accessPlansServer";
import type { AccessPlanKind } from "../../helpers/accessPlans";
import { schema, OutputType } from "./add_POST.schema";
import superjson from "superjson";
import { sql } from "kysely";
import { recordFunnelEvent } from "../../helpers/recordFunnelEvent";

const errorResponse = (message: string, status = 400) => new Response(superjson.stringify({ error: message }), { status });

const ITEM_COLUMN = {
  mock_test: "mockTestId",
  course: "courseId",
  digital_product: "digitalProductId",
  course_bundle: "bundleId",
} as const satisfies Record<AccessPlanKind, string>;

/** The bundle in this student's cart that already contains an item. */
async function cartBundleWith(userId: number, column: "mockTestId" | "courseId" | "digitalProductId", contentId: number) {
  return db
    .selectFrom("cartItems")
    .innerJoin("courseBundles", "courseBundles.id", "cartItems.bundleId")
    .innerJoin("courseBundleItems", "courseBundleItems.bundleId", "courseBundles.id")
    .select("courseBundles.title")
    .where("cartItems.userId", "=", userId)
    .where(`courseBundleItems.${column}`, "=", contentId)
    .executeTakeFirst();
}

/** Takes out the items a bundle contains, so they are not paid for twice. Returns how many went. */
async function removeItemsInBundle(userId: number, bundleId: number): Promise<number> {
  const { rows } = await sql<{ id: number }>`
    delete from cart_items ci using course_bundle_items cbi
    where ci.user_id = ${userId} and cbi.bundle_id = ${bundleId}
      and (cbi.mock_test_id = ci.mock_test_id or cbi.course_id = ci.course_id or cbi.digital_product_id = ci.digital_product_id)
    returning ci.id
  `.execute(db);
  return rows.length;
}

/*
 * Adds a test series, course, study note or bundle to the cart on one of its
 * access plans (accessPlanId; none = the main plan). Adding an item already in
 * the cart with a plan switches the cart row to that plan. A student who owns
 * the item for good cannot add it; one whose access is time-limited (running or
 * ended) can, and paying renews it. An item is never in the cart both alone and
 * inside a bundle.
 */
export async function handle(request: Request) {
  try {
    const { user } = await getServerUserSession(request);

    if (user.role === "teacher") {
      console.warn(`Teacher (ID: ${user.id}) attempted to add item to cart`);
      return errorResponse("Teachers cannot add items to cart. Please use a student account.", 403);
    }

    const input = schema.parse(superjson.parse(await request.text()));

    let kind: AccessPlanKind;
    let contentId: number;
    let noun: string;
    let entityType: "mock_test" | "course" | "digital_product" | "bundle";

    if (input.mockTestId) {
      // A live test's shadow mockTests row is not a standalone product; live tests have their own flow.
      const test = await db
        .selectFrom("mockTests")
        .select(["id", "price", "discountPrice"])
        .where("id", "=", input.mockTestId)
        .where("isPublished", "=", true)
        .where("deletedAt", "is", null)
        .where((eb) =>
          eb.not(eb.exists(eb.selectFrom("liveTests").select("liveTests.id").whereRef("liveTests.mockTestId", "=", "mockTests.id")))
        )
        .executeTakeFirst();
      if (!test) return errorResponse("Mock test not found or not available.", 404);
      if (parseFloat(String(test.discountPrice ?? test.price)) === 0) {
        return errorResponse("This test is free! You can enroll directly without adding to cart.");
      }
      [kind, contentId, noun, entityType] = ["mock_test", test.id, "test", "mock_test"];
    } else if (input.courseId) {
      const course = await db
        .selectFrom("courses")
        .select(["id", "price"])
        .where("id", "=", input.courseId)
        .where("status", "=", "published")
        .executeTakeFirst();
      if (!course) return errorResponse("Course not found or not available.", 404);
      if (parseFloat(String(course.price)) === 0) {
        return errorResponse("This course is free! You can enroll directly without adding to cart.");
      }
      [kind, contentId, noun, entityType] = ["course", course.id, "course", "course"];
    } else if (input.digitalProductId) {
      const product = await db
        .selectFrom("digitalProducts")
        .select(["id", "price"])
        .where("id", "=", input.digitalProductId)
        .where("status", "=", "published")
        .executeTakeFirst();
      if (!product) return errorResponse("Digital product not found or not available.", 404);
      if (parseFloat(String(product.price)) === 0) {
        return errorResponse("This product is free! You can access it directly without adding to cart.");
      }
      [kind, contentId, noun, entityType] = ["digital_product", product.id, "product", "digital_product"];
    } else if (input.bundleId) {
      const bundle = await db
        .selectFrom("courseBundles")
        .select(["id", "price"])
        .where("id", "=", input.bundleId)
        .where("isPublished", "=", true)
        .where((eb) => eb.exists(eb.selectFrom("courseBundleItems").select("courseBundleItems.id").whereRef("courseBundleItems.bundleId", "=", "courseBundles.id")))
        .executeTakeFirst();
      if (!bundle) return errorResponse("Bundle not found or not available.", 404);
      if (parseFloat(String(bundle.price)) === 0) {
        return errorResponse("This bundle is free! You can enroll directly without adding to cart.");
      }
      [kind, contentId, noun, entityType] = ["course_bundle", bundle.id, "bundle", "bundle"];
    } else {
      return errorResponse("Invalid request");
    }

    const owned = alreadyOwnedMessage(await loadAccessState(db, kind, user.id, contentId), noun);
    if (owned) return errorResponse(`${owned} Visit your dashboard to access it.`);

    const plan = await resolveAccessPlan(db, kind, contentId, input.accessPlanId);

    const itemColumn = ITEM_COLUMN[kind];
    const existing = await db
      .selectFrom("cartItems")
      .select(["id", "accessPlanId"])
      .where("userId", "=", user.id)
      .where(itemColumn, "=", contentId)
      .executeTakeFirst();

    if (existing) {
      if (input.accessPlanId !== undefined && existing.accessPlanId !== plan.planId) {
        await db.updateTable("cartItems").set({ accessPlanId: plan.planId }).where("id", "=", existing.id).execute();
        return new Response(superjson.stringify({ message: "Plan updated in your cart." } satisfies OutputType));
      }
      return new Response(superjson.stringify({ message: "Item is already in your cart." } satisfies OutputType));
    }

    if (itemColumn !== "bundleId") {
      const inside = await cartBundleWith(user.id, itemColumn, contentId);
      if (inside) return errorResponse(`This ${noun} is part of the bundle "${inside.title}" in your cart.`);
    }

    try {
      await db
        .insertInto("cartItems")
        .values({
          userId: user.id,
          mockTestId: kind === "mock_test" ? contentId : null,
          courseId: kind === "course" ? contentId : null,
          digitalProductId: kind === "digital_product" ? contentId : null,
          bundleId: kind === "course_bundle" ? contentId : null,
          accessPlanId: plan.planId,
        })
        .execute();
    } catch (insertError) {
      // A double tap races two inserts; the loser hits the unique key and the item is in the cart either way.
      if ((insertError as { code?: string }).code === "23505") {
        return new Response(superjson.stringify({ message: "Item is already in your cart." } satisfies OutputType));
      }
      throw insertError;
    }
    const replaced = kind === "course_bundle" ? await removeItemsInBundle(user.id, contentId) : 0;
    await recordFunnelEvent({ event: "cart_add", request, userId: user.id, entityType, entityId: contentId });

    const message =
      replaced > 0
        ? `Bundle added to cart. ${replaced === 1 ? "1 item" : `${replaced} items`} it already includes ${replaced === 1 ? "was" : "were"} taken out.`
        : "Item added to cart successfully.";
    return new Response(superjson.stringify({ message } satisfies OutputType));
  } catch (error) {
    if (error instanceof AccessPlanError) return errorResponse(error.message, error.status);
    console.error("Failed to add item to cart:", error);
    const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: "Failed to add item to cart.", details: errorMessage }), { status: 500 });
  }
}
