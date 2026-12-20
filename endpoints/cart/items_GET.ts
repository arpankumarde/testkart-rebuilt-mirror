import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { OutputType, CartItem, CartItemAccess } from "./items_GET.schema";
import superjson from "superjson";
import { courseDiscountPrice, courseEffectivePrice } from "../../helpers/coursePricing";
import { productDiscountPrice, productEffectivePrice } from "../../helpers/digitalProductPricing";
import { loadCartAutoCandidates } from "../../helpers/courseCouponOffersServer";
import { pickAutoOffers, type StackLine } from "../../helpers/cartCouponStack";
import { autoOfferLines } from "../../helpers/cartCouponStackServer";
import {
  cartAccessMonthsSql,
  cartCourseDiscountPriceSql,
  cartCourseListPriceSql,
  cartProductDiscountPriceSql,
  cartProductListPriceSql,
  cartTestDiscountPriceSql,
  cartTestPriceSql,
  loadAccessStates,
  loadExtraPlans,
  mainPlanFromItem,
} from "../../helpers/accessPlansServer";
import { sortAccessPlans, type AccessPlanKind } from "../../helpers/accessPlans";
import { bundleCartItem, loadCartBundles } from "../../helpers/cartBundleServer";

export async function handle(request: Request) {
  try {
    const { user } = await getServerUserSession(request);
    const clientKnowsBundles = new URL(request.url).searchParams.get("bundles") === "1";

    const cartItems = await db
      .selectFrom("cartItems")
      .leftJoin("mockTests", "cartItems.mockTestId", "mockTests.id")
      .leftJoin("courses", "cartItems.courseId", "courses.id")
      .leftJoin("digitalProducts", "cartItems.digitalProductId", "digitalProducts.id")
      .leftJoin("accessPlans as cartPlan", "cartPlan.id", "cartItems.accessPlanId")
      .leftJoin("teachers", "courses.teacherId", "teachers.id")
      .leftJoin("teachers as productTeacher", "digitalProducts.teacherId", "productTeacher.id")
      .where("cartItems.userId", "=", user.id)
      .where("cartItems.bundleId", "is", null)
      .select([
        "cartItems.id as cartItemId",
        "cartItems.addedAt",
        "cartItems.mockTestId",
        "cartItems.courseId",
        "cartPlan.id as accessPlanId",
        cartAccessMonthsSql.as("accessMonths"),
        "mockTests.title as testTitle",
        "mockTests.slug as testSlug",
        cartTestPriceSql.as("testPrice"),
        cartTestDiscountPriceSql.as("testDiscountPrice"),
        "mockTests.price as testMainPrice",
        "mockTests.discountPrice as testMainDiscountPrice",
        "mockTests.accessMonths as testMainMonths",
        "mockTests.thumbnailUrl as testThumbnailUrl",
        "mockTests.creatorName as testCreatorName",
        "courses.title as courseTitle",
        "courses.slug as courseSlug",
        cartCourseListPriceSql.as("coursePrice"),
        cartCourseDiscountPriceSql.as("courseDiscountPrice"),
        "courses.price as courseMainPrice",
        "courses.discountPrice as courseMainDiscountPrice",
        "courses.accessMonths as courseMainMonths",
        "courses.thumbnailUrl as courseThumbnailUrl",
        "courses.thumbnailImageUrl as courseThumbnailImageUrl",
        "courses.teacherId as courseTeacherId",
        "teachers.displayName as courseTeacherName",
        "cartItems.digitalProductId",
        "digitalProducts.title as digitalProductTitle",
        "digitalProducts.slug as digitalProductSlug",
        cartProductListPriceSql.as("digitalProductPrice"),
        cartProductDiscountPriceSql.as("digitalProductDiscountPrice"),
        "digitalProducts.price as digitalProductMainPrice",
        "digitalProducts.discountPrice as digitalProductMainDiscountPrice",
        "digitalProducts.accessMonths as digitalProductMainMonths",
        "digitalProducts.teacherId as digitalProductTeacherId",
        "digitalProducts.thumbnailUrl as digitalProductThumbnailUrl",
        "productTeacher.displayName as digitalProductTeacherName",
      ])
      .orderBy("cartItems.addedAt", "desc")
      .execute();

    const idsOf = (pick: (row: (typeof cartItems)[number]) => number | null) =>
      cartItems.map(pick).filter((id): id is number => id !== null);
    const testIds = idsOf((r) => r.mockTestId);
    const courseIds = idsOf((r) => r.courseId);
    const productIds = idsOf((r) => r.digitalProductId);
    const [testPlans, coursePlans, productPlans, testAccess, courseAccess, productAccess] = await Promise.all([
      loadExtraPlans(db, "mock_test", testIds),
      loadExtraPlans(db, "course", courseIds),
      loadExtraPlans(db, "digital_product", productIds),
      loadAccessStates(db, "mock_test", user.id, testIds),
      loadAccessStates(db, "course", user.id, courseIds),
      loadAccessStates(db, "digital_product", user.id, productIds),
    ]);

    const accessFor = (
      kind: AccessPlanKind,
      id: number,
      main: { price: string | null; discountPrice: string | null; months: number | null },
      row: (typeof cartItems)[number]
    ): CartItemAccess => {
      const extras = (kind === "mock_test" ? testPlans : kind === "course" ? coursePlans : productPlans).get(id) ?? [];
      const state = (kind === "mock_test" ? testAccess : kind === "course" ? courseAccess : productAccess).get(id);
      return {
        accessPlanId: row.accessPlanId,
        accessMonths: row.accessMonths,
        plans: extras.length ? sortAccessPlans([mainPlanFromItem(kind, { price: main.price, discountPrice: main.discountPrice, accessMonths: main.months }), ...extras]) : [],
        renewsUntil: state?.owned && !state.lifetime ? state.expiresAt : null,
      };
    };

    const singleItems: CartItem[] = cartItems.map((item) => {
      if (item.mockTestId) {
        return {
          type: 'test' as const,
          cartItemId: item.cartItemId,
          mockTestId: item.mockTestId,
          slug: item.testSlug!,
          title: item.testTitle!,
          price: parseFloat(item.testPrice!),
          discountPrice: item.testDiscountPrice ? parseFloat(item.testDiscountPrice) : null,
          thumbnailUrl: item.testThumbnailUrl,
          creatorName: item.testCreatorName,
          ...accessFor("mock_test", item.mockTestId, { price: item.testMainPrice, discountPrice: item.testMainDiscountPrice, months: item.testMainMonths }, item),
        };
      } else if (item.courseId) {
        return {
          type: 'course' as const,
          cartItemId: item.cartItemId,
          courseId: item.courseId,
          slug: item.courseSlug!,
          title: item.courseTitle!,
          price: parseFloat(item.coursePrice!),
          discountPrice: courseDiscountPrice(item.coursePrice, item.courseDiscountPrice),
          thumbnailUrl: item.courseThumbnailUrl,
          thumbnailImageUrl: item.courseThumbnailImageUrl,
          teacherName: item.courseTeacherName,
          ...accessFor("course", item.courseId, { price: item.courseMainPrice, discountPrice: item.courseMainDiscountPrice, months: item.courseMainMonths }, item),
        };
      } else {
        return {
          type: 'digitalProduct' as const,
          cartItemId: item.cartItemId,
          digitalProductId: item.digitalProductId!,
          slug: item.digitalProductSlug!,
          title: item.digitalProductTitle!,
          price: parseFloat(item.digitalProductPrice!),
          discountPrice: productDiscountPrice(item.digitalProductPrice, item.digitalProductDiscountPrice),
          thumbnailUrl: item.digitalProductThumbnailUrl,
          teacherName: item.digitalProductTeacherName,
          ...accessFor("digital_product", item.digitalProductId!, { price: item.digitalProductMainPrice, discountPrice: item.digitalProductMainDiscountPrice, months: item.digitalProductMainMonths }, item),
        };
      }
    });

    const bundles = clientKnowsBundles ? await loadCartBundles(db, user.id) : [];
    const bundleAccess = await loadAccessStates(db, "course_bundle", user.id, bundles.map((b) => b.bundleId));
    const addedAt = (value: Date | null) => (value ? new Date(value).getTime() : 0);
    const items: CartItem[] = [
      ...singleItems.map((item, i) => ({ item, at: addedAt(cartItems[i].addedAt) })),
      ...bundles.map((bundle) => {
        const state = bundleAccess.get(bundle.bundleId);
        return { item: bundleCartItem(bundle, state?.owned && !state.lifetime ? state.expiresAt : null), at: addedAt(bundle.addedAt) };
      }),
    ]
      .sort((a, b) => b.at - a.at)
      .map(({ item }) => item);

    // The same picks checkout makes when no Tcoins are used.
    const offerLines = cartItems.flatMap((item): StackLine[] => {
      if (item.mockTestId) return [];
      if (item.courseId !== null) {
        return [{ kind: "course", id: item.courseId, teacherId: item.courseTeacherId, price: courseEffectivePrice(item.coursePrice, item.courseDiscountPrice) }];
      }
      if (item.digitalProductId !== null) {
        return [{
          kind: "digitalProduct",
          id: item.digitalProductId,
          teacherId: item.digitalProductTeacherId,
          price: productEffectivePrice(item.digitalProductPrice, item.digitalProductDiscountPrice),
        }];
      }
      return [];
    });
    const autoCandidates = await loadCartAutoCandidates({ userId: user.id, lines: autoOfferLines(offerLines) });
    const autoCoupons = pickAutoOffers(autoCandidates, offerLines);

    return new Response(
      superjson.stringify({ items, autoCoupon: autoCoupons[0] ?? null, autoCoupons } satisfies OutputType)
    );
  } catch (error) {
    console.error("Failed to fetch cart items:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(
      superjson.stringify({
        error: "Failed to fetch cart items.",
        details: errorMessage,
      }),
      { status: 500 }
    );
  }
}
