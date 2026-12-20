import { sql, type Kysely, type Transaction } from "kysely";
import type { DB } from "./schema";
import { alreadyOwnedMessage, loadAccessState, loadExtraPlans, mainPlanFromItem } from "./accessPlansServer";
import { accessPlanDiscount, accessPlanPrice, sortAccessPlans, type AccessPlan } from "./accessPlans";
import { splitBundlePrice } from "./bundleOrderSplit";
import { lineKey, type StackedCoupons, type StackLine } from "./cartCouponStack";
import { orderItemDiscount } from "./cartCouponStackServer";
import { courseEffectivePrice } from "./coursePricing";
import { getOrdinaryEducationBundleMarketplaceFee } from "./fixedPriceEducationMarketplaceFee";
import type { CartItemBundle } from "../endpoints/cart/items_GET.schema";

/*
 * Bundles in the cart. Only clients that say they know bundles get them (cart/items?bundles=1 and
 * the matching flags on cart/quote and the checkouts): the mobile app does not, so its cart and
 * its totals leave them out and they stay in the account's cart.
 *
 * A cart holding one bundle and nothing else becomes the same order the bundle page makes
 * (orders.bundle_id, no order items). Next to other items a bundle becomes one order item per
 * thing inside it, tagged with order_items.bundle_id, because commission, invoices and earnings
 * read a mixed order from its items.
 */

type Executor = Kysely<DB> | Transaction<DB>;

export type BundleProduct = {
  bundleId: number;
  title: string;
  slug: string;
  thumbnailUrl: string | null;
  teacherId: number;
  teacherName: string | null;
  isPublished: boolean;
  itemCount: number;
  /** null = the main plan. */
  accessPlanId: number | null;
  accessMonths: number | null;
  plans: AccessPlan[];
  listPrice: number;
  discountPrice: number | null;
  sellingPrice: number;
};

export type CartBundle = BundleProduct & { cartItemId: number };

/** Bundles on the plan each ref names, in the given order. A plan no longer offered falls back to the main plan. */
export async function loadBundleProducts(
  executor: Executor,
  refs: { id: number; accessPlanId?: number | null }[]
): Promise<BundleProduct[]> {
  if (refs.length === 0) return [];
  const ids = refs.map((r) => r.id);
  const rows = await executor
    .selectFrom("courseBundles")
    .leftJoin("teachers", "teachers.id", "courseBundles.teacherId")
    .select((eb) => [
      "courseBundles.id",
      "courseBundles.title",
      "courseBundles.slug",
      "courseBundles.thumbnailUrl",
      "courseBundles.teacherId",
      "courseBundles.price",
      "courseBundles.originalPrice",
      "courseBundles.accessMonths",
      "courseBundles.isPublished",
      "teachers.displayName as teacherName",
      eb
        .selectFrom("courseBundleItems")
        .select((b) => b.fn.countAll<string>().as("n"))
        .whereRef("courseBundleItems.bundleId", "=", "courseBundles.id")
        .as("itemCount"),
    ])
    .where("courseBundles.id", "in", ids)
    .execute();
  const extraPlans = await loadExtraPlans(executor, "course_bundle", ids);

  return refs.flatMap((ref): BundleProduct[] => {
    const row = rows.find((r) => r.id === ref.id);
    if (!row) return [];
    const main = mainPlanFromItem("course_bundle", row);
    const extras = extraPlans.get(ref.id) ?? [];
    const plan = extras.find((p) => p.id === ref.accessPlanId) ?? main;
    return [
      {
        bundleId: row.id,
        title: row.title,
        slug: row.slug,
        thumbnailUrl: row.thumbnailUrl,
        teacherId: row.teacherId,
        teacherName: row.teacherName,
        isPublished: !!row.isPublished,
        itemCount: Number(row.itemCount ?? 0),
        accessPlanId: plan.id,
        accessMonths: plan.months,
        plans: extras.length ? sortAccessPlans([main, ...extras]) : [],
        listPrice: plan.price,
        discountPrice: accessPlanDiscount(plan),
        sellingPrice: accessPlanPrice(plan),
      },
    ];
  });
}

/** The bundles in a student's cart, newest first. */
export async function loadCartBundles(executor: Executor, userId: number): Promise<(CartBundle & { addedAt: Date | null })[]> {
  const rows = await executor
    .selectFrom("cartItems")
    .select(["id", "bundleId", "accessPlanId", "addedAt"])
    .where("userId", "=", userId)
    .where("bundleId", "is not", null)
    .orderBy("addedAt", "desc")
    .execute();
  const products = await loadBundleProducts(executor, rows.map((r) => ({ id: r.bundleId!, accessPlanId: r.accessPlanId })));
  return rows.flatMap((row) => {
    const product = products.find((p) => p.bundleId === row.bundleId);
    return product ? [{ ...product, cartItemId: row.id, addedAt: row.addedAt }] : [];
  });
}

export const bundleCartItem = (bundle: CartBundle, renewsUntil: Date | null): CartItemBundle => ({
  type: "bundle",
  cartItemId: bundle.cartItemId,
  bundleId: bundle.bundleId,
  slug: bundle.slug,
  title: bundle.title,
  price: bundle.listPrice,
  discountPrice: bundle.discountPrice,
  thumbnailUrl: bundle.thumbnailUrl,
  teacherName: bundle.teacherName,
  itemCount: bundle.itemCount,
  accessPlanId: bundle.accessPlanId,
  accessMonths: bundle.accessMonths,
  plans: bundle.plans,
  renewsUntil,
});

export const bundleStackLines = (bundles: BundleProduct[]): StackLine[] =>
  bundles.map((b) => ({ kind: "bundle", id: b.bundleId, teacherId: b.teacherId, price: b.sellingPrice }));

/** The cart's bundles for a checkout. Throws with a message for the student when one can no longer be bought. */
export async function loadCheckoutBundles(trx: Transaction<DB>, userId: number, clientKnowsBundles: boolean): Promise<CartBundle[]> {
  if (!clientKnowsBundles) return [];
  const bundles = await loadCartBundles(trx, userId);
  for (const bundle of bundles) {
    if (!bundle.isPublished) {
      throw new Error(`The bundle "${bundle.title}" is no longer on sale. Remove it from your cart to continue.`);
    }
    if (alreadyOwnedMessage(await loadAccessState(trx, "course_bundle", userId, bundle.bundleId), "bundle")) {
      throw new Error(`You already have the bundle "${bundle.title}". Remove it from your cart to continue.`);
    }
  }
  return bundles;
}

const bundleFee = (trx: Transaction<DB>, bundle: BundleProduct) =>
  getOrdinaryEducationBundleMarketplaceFee(bundle.bundleId, bundle.teacherId, trx);

/** The order columns of a cart that is one bundle and nothing else; nothing for any other cart. */
export async function soloBundleColumns(trx: Transaction<DB>, bundles: BundleProduct[], otherItems: number) {
  if (bundles.length !== 1 || otherItems > 0) return {};
  const [bundle] = bundles;
  return {
    bundleId: bundle.bundleId,
    bundleAccessPlanId: bundle.accessPlanId,
    bundleAccessMonths: bundle.accessMonths,
    platformFeePercentage: (await bundleFee(trx, bundle)).toFixed(2),
  };
}

/**
 * Order items for the bundles of a mixed cart; none when soloBundleColumns made the order. Only the
 * bundle teacher's own items that are not live tests get a row, so the whole price is credited to
 * the teacher who sells the bundle. The student still gets everything in it with the bundle itself.
 */
export async function bundleOrderItems(
  trx: Transaction<DB>,
  bundles: BundleProduct[],
  otherItems: number,
  stack: StackedCoupons,
  orderId: number
) {
  if (bundles.length + otherItems <= 1) return [];
  const rows = [];
  for (const bundle of bundles) {
    const contents = await trx
      .selectFrom("courseBundleItems as item")
      .leftJoin("mockTests as test", "test.id", "item.mockTestId")
      .leftJoin("courses as course", "course.id", "item.courseId")
      .leftJoin("digitalProducts as product", "product.id", "item.digitalProductId")
      .select([
        "item.mockTestId",
        "item.courseId",
        "item.digitalProductId",
        sql<string | null>`coalesce(test.price, course.price, product.price)`.as("price"),
        sql<string | null>`case when test.id is not null then test.discount_price when course.id is not null then course.discount_price else product.discount_price end`.as("discountPrice"),
      ])
      .where("item.bundleId", "=", bundle.bundleId)
      .where(sql<boolean>`coalesce(test.teacher_id, course.teacher_id, product.teacher_id) = ${bundle.teacherId}`)
      .where(sql<boolean>`not exists (select 1 from live_tests lt where lt.mock_test_id = item.mock_test_id)`)
      .orderBy("item.id")
      .execute();
    if (contents.length === 0) {
      throw new Error(`"${bundle.title}" has to be bought on its own. Pay for it separately from your other items.`);
    }
    const discount = orderItemDiscount(stack, lineKey({ kind: "bundle", id: bundle.bundleId }));
    const shares = splitBundlePrice(
      bundle.sellingPrice,
      Number(discount.discountAmount),
      contents.map((c) => courseEffectivePrice(c.price, c.discountPrice))
    );
    const platformFeePercentage = (await bundleFee(trx, bundle)).toFixed(2);
    for (const [i, item] of contents.entries()) {
      rows.push({
        orderId,
        bundleId: bundle.bundleId,
        mockTestId: item.mockTestId,
        courseId: item.courseId,
        digitalProductId: item.digitalProductId,
        priceAtPurchase: shares[i].price.toFixed(2),
        discountAmount: shares[i].discount.toFixed(2),
        autoDiscountAmount: "0.00",
        accessPlanId: null,
        accessMonths: bundle.accessMonths,
        platformFeePercentage,
      });
    }
  }
  return rows;
}

/**
 * Takes what an order paid for out of the Testkart cart. A cart order clears everything except
 * bundles it did not include (the mobile app's checkout leaves those out). A bundle order clears
 * that bundle and any item it contains.
 */
export async function clearPaidCart(trx: Transaction<DB>, userId: number, orderId: number): Promise<void> {
  await sql`
    delete from cart_items ci using orders o
    where o.id = ${orderId} and ci.user_id = ${userId} and (
      (o.bundle_id is null and ci.bundle_id is null)
      or ci.bundle_id = o.bundle_id
      or exists (select 1 from order_items oi where oi.order_id = o.id and oi.bundle_id = ci.bundle_id)
      or exists (
        select 1 from course_bundle_items cbi
        where cbi.bundle_id = o.bundle_id
          and (cbi.mock_test_id = ci.mock_test_id or cbi.course_id = ci.course_id or cbi.digital_product_id = ci.digital_product_id)
      )
    )
  `.execute(trx);
}

/** The ids of the bundles an order holds as tagged items. */
export async function taggedBundleIds(executor: Executor, orderId: number): Promise<number[]> {
  const rows = await executor
    .selectFrom("orderItems")
    .select("bundleId")
    .distinct()
    .where("orderId", "=", orderId)
    .where("bundleId", "is not", null)
    .execute();
  return rows.map((r) => r.bundleId!);
}