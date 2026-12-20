import { db } from "./db";
import { loadExtraPlans, mainPlanFromItem } from "./accessPlansServer";
import { accessPlanDiscount, sortAccessPlans, type AccessPlan, type AccessPlanKind } from "./accessPlans";
import type { StackLine } from "./cartCouponStack";
import { guestCartItemId, type GuestCartKind, type GuestCartRef } from "./guestCartRef";
import { bundleCartItem, bundleStackLines, loadBundleProducts } from "./cartBundleServer";
import type { CartItem, CartItemAccess } from "../endpoints/cart/items_GET.schema";

export type LoadedGuestCart = {
  items: CartItem[];
  lines: StackLine[];
  /** Items that are free, unpublished, gone, or inside a bundle in this cart; the browser drops them. */
  unavailable: { kind: GuestCartKind; id: number; inBundle?: string }[];
};

/** The plan an item buys, with the prices and plan list the cart shows. A plan no longer offered falls back to the main plan. */
function planOf(
  kind: AccessPlanKind,
  item: { price: string | null; discountPrice: string | null; accessMonths: number | null },
  extras: AccessPlan[],
  accessPlanId: number | null | undefined
): { price: number; discountPrice: number | null; access: CartItemAccess } {
  const main = mainPlanFromItem(kind, item);
  const plan = extras.find((p) => p.id === accessPlanId) ?? main;
  // A test's own discount is used as saved, the way cart/items and checkout read it; every other price follows the course rule.
  const discountPrice = kind === "mock_test" && plan === main ? main.discountPrice || null : accessPlanDiscount(plan);
  return {
    price: plan.price,
    discountPrice,
    access: {
      accessPlanId: plan.id,
      accessMonths: plan.months,
      plans: extras.length ? sortAccessPlans([main, ...extras]) : [],
      renewsUntil: null,
    },
  };
}

/**
 * Loads what a signed-out visitor picked, in the order given, with the same
 * "on sale" rules as cart/add and the same prices as cart/items.
 */
export async function loadGuestCart(refs: GuestCartRef[]): Promise<LoadedGuestCart> {
  const picked = refs.filter((ref, i) => refs.findIndex((r) => r.kind === ref.kind && r.id === ref.id) === i);
  const idsOf = (kind: GuestCartKind) => picked.filter((r) => r.kind === kind).map((r) => r.id);
  const testIds = idsOf("test");
  const courseIds = idsOf("course");
  const productIds = idsOf("digitalProduct");

  const [tests, courses, products, testPlans, coursePlans, productPlans] = await Promise.all([
    testIds.length
      ? db
          .selectFrom("mockTests")
          .select(["id", "title", "slug", "price", "discountPrice", "accessMonths", "thumbnailUrl", "creatorName", "teacherId"])
          .where("id", "in", testIds)
          .where("isPublished", "=", true)
          .where("deletedAt", "is", null)
          .where((eb) =>
            eb.not(eb.exists(eb.selectFrom("liveTests").select("liveTests.id").whereRef("liveTests.mockTestId", "=", "mockTests.id")))
          )
          .execute()
      : [],
    courseIds.length
      ? db
          .selectFrom("courses")
          .leftJoin("teachers", "teachers.id", "courses.teacherId")
          .select([
            "courses.id", "courses.title", "courses.slug", "courses.price", "courses.discountPrice", "courses.accessMonths",
            "courses.thumbnailUrl", "courses.thumbnailImageUrl", "courses.teacherId", "teachers.displayName as teacherName",
          ])
          .where("courses.id", "in", courseIds)
          .where("courses.status", "=", "published")
          .execute()
      : [],
    productIds.length
      ? db
          .selectFrom("digitalProducts")
          .leftJoin("teachers", "teachers.id", "digitalProducts.teacherId")
          .select([
            "digitalProducts.id", "digitalProducts.title", "digitalProducts.slug", "digitalProducts.price", "digitalProducts.discountPrice",
            "digitalProducts.accessMonths", "digitalProducts.thumbnailUrl", "digitalProducts.teacherId", "teachers.displayName as teacherName",
          ])
          .where("digitalProducts.id", "in", productIds)
          .where("digitalProducts.status", "=", "published")
          .execute()
      : [],
    loadExtraPlans(db, "mock_test", testIds),
    loadExtraPlans(db, "course", courseIds),
    loadExtraPlans(db, "digital_product", productIds),
  ]);

  const bundles = (await loadBundleProducts(db, picked.filter((r) => r.kind === "bundle"))).filter(
    (b) => b.isPublished && b.itemCount > 0 && Number(b.sellingPrice) > 0
  );
  const bundled = bundles.length
    ? await db
        .selectFrom("courseBundleItems")
        .select(["bundleId", "mockTestId", "courseId", "digitalProductId"])
        .where("bundleId", "in", bundles.map((b) => b.bundleId))
        .execute()
    : [];
  const bundleHolding = ({ kind, id }: GuestCartRef) => {
    if (kind === "bundle") return undefined;
    const column = kind === "test" ? "mockTestId" : kind === "course" ? "courseId" : "digitalProductId";
    const row = bundled.find((b) => b[column] === id);
    return row && bundles.find((b) => b.bundleId === row.bundleId);
  };

  const cart: LoadedGuestCart = { items: [], lines: [], unavailable: [] };
  for (const ref of picked) {
    const { kind, id } = ref;
    const cartItemId = guestCartItemId(kind, id);
    const holder = bundleHolding(ref);
    if (holder) {
      cart.unavailable.push({ kind, id, inBundle: holder.title });
      continue;
    }
    if (kind === "bundle") {
      const bundle = bundles.find((b) => b.bundleId === id);
      if (bundle) {
        cart.items.push(bundleCartItem({ ...bundle, cartItemId }, null));
        cart.lines.push(...bundleStackLines([bundle]));
        continue;
      }
    } else if (kind === "test") {
      const row = tests.find((t) => t.id === id);
      if (row && Number(row.discountPrice ?? row.price) > 0) {
        const { access, ...prices } = planOf("mock_test", row, testPlans.get(id) ?? [], ref.accessPlanId);
        cart.items.push({
          type: "test", cartItemId, mockTestId: id, slug: row.slug, title: row.title,
          thumbnailUrl: row.thumbnailUrl, creatorName: row.creatorName, ...prices, ...access,
        });
        cart.lines.push({ kind, id, teacherId: row.teacherId, price: prices.discountPrice ?? prices.price });
        continue;
      }
    } else if (kind === "course") {
      const row = courses.find((c) => c.id === id);
      if (row && Number(row.price) > 0) {
        const { access, ...prices } = planOf("course", row, coursePlans.get(id) ?? [], ref.accessPlanId);
        cart.items.push({
          type: "course", cartItemId, courseId: id, slug: row.slug, title: row.title, thumbnailUrl: row.thumbnailUrl,
          thumbnailImageUrl: row.thumbnailImageUrl, teacherName: row.teacherName, ...prices, ...access,
        });
        cart.lines.push({ kind, id, teacherId: row.teacherId, price: prices.discountPrice ?? prices.price });
        continue;
      }
    } else {
      const row = products.find((p) => p.id === id);
      if (row && Number(row.price) > 0) {
        const { access, ...prices } = planOf("digital_product", row, productPlans.get(id) ?? [], ref.accessPlanId);
        cart.items.push({
          type: "digitalProduct", cartItemId, digitalProductId: id, slug: row.slug, title: row.title,
          thumbnailUrl: row.thumbnailUrl, teacherName: row.teacherName, ...prices, ...access,
        });
        cart.lines.push({ kind, id, teacherId: row.teacherId, price: prices.discountPrice ?? prices.price });
        continue;
      }
    }
    cart.unavailable.push({ kind, id });
  }
  return cart;
}