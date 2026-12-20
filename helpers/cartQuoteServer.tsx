import { db } from "./db";
import { priceCouponStack, type StackLine, type StackLineKind } from "./cartCouponStack";
import { offerCoversLine } from "./courseCouponOffer";
import { loadPlatformCouponOptions, previewCartCoupons, type ChosenRef } from "./cartCouponStackServer";
import type { OutputType as CartQuote, QuoteCoupon } from "../endpoints/cart/quote_POST.schema";

/** Prices for someone signed out. No account has this id, so per-student limits and Spin & Win coupons stay out of it. */
export const VISITOR_ID = 0;

export const SPIN_COUPON_NEEDS_SIGN_IN = "This is a Spin & Win coupon. Sign in to the account that won it to use it.";

const itemOfKey = (key: string) => {
  const [kind, id] = key.split(":");
  return { kind: kind as StackLineKind, id: Number(id) };
};

/**
 * A cart's coupons as checkout will charge them: the automatic teacher offers,
 * the coupon the student chose on top, and every Testkart coupon they could
 * pick instead, each priced against these lines. A preview only; checkout
 * prices and locks everything again. Pass VISITOR_ID for someone signed out.
 */
export async function buildCartQuote({
  userId,
  lines,
  chosen,
}: {
  userId: number;
  lines: StackLine[];
  chosen: ChosenRef | null;
}): Promise<CartQuote> {
  const [preview, allOptions] = await Promise.all([
    previewCartCoupons({ userId, lines, chosen }),
    loadPlatformCouponOptions(userId),
  ]);
  const hasBundle = lines.some((line) => line.kind === "bundle");
  const options = hasBundle ? allOptions : allOptions.filter((option) => option.chosen.promo.appliesTo !== "bundles");

  const teacherIds = [...new Set(preview.autoOffers.map((o) => o.teacherId))];
  const teachers = teacherIds.length
    ? await db.selectFrom("teachers").select(["id", "displayName"]).where("id", "in", teacherIds).execute()
    : [];
  const teacherName = new Map(teachers.map((t) => [t.id, t.displayName]));

  const coupons: QuoteCoupon[] = options.map((option) => {
    const priced = priceCouponStack({ lines, autoCandidates: preview.autoCandidates, chosen: option.chosen });
    const terms =
      option.chosen.source === "spin"
        ? {
            discountType: option.chosen.spin.discountType === "percentage" ? ("percentage" as const) : ("fixed" as const),
            discountValue: option.chosen.spin.discountValue,
            minOrderValue: option.chosen.spin.minOrderValue,
            maxDiscountAmount: option.chosen.spin.maxDiscountAmount,
          }
        : {
            discountType: option.chosen.promo.discountType,
            discountValue: option.chosen.promo.discountValue,
            minOrderValue: option.chosen.promo.minPurchaseAmount,
            maxDiscountAmount: option.chosen.promo.maxDiscountAmount,
          };
    return {
      promoCodeId: option.chosen.promo.id,
      code: option.chosen.promo.code,
      source: option.source,
      ...terms,
      categories: option.categories,
      appliesTo: option.chosen.promo.appliesTo,
      expiresAt: option.expiresAt,
      estimate: priced.chosen?.discountAmount ?? null,
      reason: priced.chosen ? null : priced.chosenError ?? "This coupon does not apply to this cart.",
    };
  });

  const autoCodeFor = (line: { kind: StackLineKind; id: number }) =>
    preview.autoOffers.find((o) => offerCoversLine(o, line))?.code ?? null;
  return {
    subtotal: preview.subtotal,
    lines: preview.lines.map((line) => ({
      kind: line.kind,
      id: line.id,
      price: line.price,
      autoDiscount: line.autoDiscount,
      autoCode: line.autoDiscount > 0 ? autoCodeFor(line) : null,
      priceAfterTeacher: Math.round((line.price - line.autoDiscount) * 100) / 100,
      chosenDiscount: line.chosenDiscount,
    })),
    autoOffers: preview.autoOffers.map((o) => ({ ...o, teacherName: teacherName.get(o.teacherId) ?? null })),
    teacherDiscount: preview.teacherDiscount,
    chosen: preview.chosen
      ? {
          promoCodeId: preview.chosen.promoCodeId,
          code: preview.chosen.code,
          source: preview.chosen.source,
          discountAmount: preview.chosen.discountAmount,
          eligibleItems: preview.chosen.eligibleKeys.map(itemOfKey),
          replacesAutoOn: preview.chosen.replacesAutoOn,
          replacesAutoOnItems: preview.chosen.replacesAutoOnKeys.map(itemOfKey),
        }
      : null,
    chosenError: preview.chosenError,
    discountAmount: preview.discountAmount,
    payable: preview.payable,
    coupons,
  };
}