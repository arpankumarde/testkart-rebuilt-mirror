import { accessPlanPrice, type AccessPlan } from "./accessPlans";
import { priceCouponStack, type StackedCoupons, type StackLine, type StackLineKind, type StackPromo } from "./cartCouponStack";
import type { CourseCouponCandidate } from "./courseCouponOffer";
import { promoDiscountFor } from "./promoCodeDiscount";
import { promoCodeAppliesToItem, type PromoItemType } from "./promoCodeEligibility";

/*
 * Pricing for a checkout on a teacher's TeachApp store. Pure: helpers/storeCheckoutServer loads the
 * rows, and endpoints/store/quote and endpoints/store/checkout share this.
 *
 * Only the store teacher's own codes and offers count. Testkart coupons (admin codes, Spin & Win) and
 * Tcoins never apply on a store. The teacher's public code takes money off their courses and notes by
 * itself, as it does on Testkart; a typed code replaces that on the items it covers, and is used only
 * when it saves the student more.
 */

export const STORE_ITEM_KINDS = ["test", "course", "notes", "live", "bundle"] as const;
export type StoreItemKind = (typeof STORE_ITEM_KINDS)[number];
type SoloKind = "live" | "bundle";

export type StoreLine = { kind: StoreItemKind; id: number; teacherId: number; price: number };

export const MAX_STORE_ITEMS = 30;
export const STORE_CODE_INVALID = "This code does not work on this store. Check the spelling and try again.";
export const STORE_PLAN_GONE = "This access plan is no longer offered. Pick another one on its page.";

const STACK_KIND: Record<Exclude<StoreItemKind, SoloKind>, StackLineKind> = {
  test: "test",
  course: "course",
  notes: "digitalProduct",
};

export const STORE_PROMO_ITEM: Record<StoreItemKind, PromoItemType> = {
  test: "test",
  course: "course",
  notes: "digital_product",
  live: "live_test",
  bundle: "bundle",
};

export const isSoloKind = (kind: StoreItemKind): kind is SoloKind => kind === "live" || kind === "bundle";

/** The key of a line in StackedCoupons.lines and for orderItemDiscount. */
export const storeLineKey = (line: { kind: StoreItemKind; id: number }): string =>
  `${isSoloKind(line.kind) ? line.kind : STACK_KIND[line.kind]}:${line.id}`;

/** Why these items cannot be paid for together, or null when they can. */
export function storeBasketProblem(items: { kind: StoreItemKind; id: number }[]): string | null {
  if (items.length === 0) return "Your cart is empty.";
  if (new Set(items.map(storeLineKey)).size !== items.length) return "An item is in the cart twice.";
  if (items.length > 1 && items.some((item) => isSoloKind(item.kind))) return "Bundles and live tests are bought on their own.";
  return null;
}

export const toStackLines = (lines: StoreLine[]): StackLine[] =>
  lines.flatMap((l) => (isSoloKind(l.kind) ? [] : [{ kind: STACK_KIND[l.kind], id: l.id, teacherId: l.teacherId, price: l.price }]));

/**
 * The item on the plan the student picked: that plan's price and length, or the item's own for the main
 * plan (no planId). planId is always the one asked for, so the caller can tell which plan a price is for.
 */
export function onStorePlan<T extends { price: number; accessMonths: number | null; problem: string | null }>(
  item: T,
  planId: number | null,
  extraPlans: AccessPlan[]
): T & { planId: number | null } {
  if (planId === null || item.problem !== null) return { ...item, planId };
  const plan = extraPlans.find((p) => p.id === planId);
  const price = plan ? accessPlanPrice(plan) : 0;
  if (!plan || !(price > 0)) return { ...item, planId, problem: STORE_PLAN_GONE };
  return { ...item, planId, price, accessMonths: plan.months };
}

const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

/** A live test or a bundle: no automatic offers, so only a typed code can take money off. */
function priceSolo(line: StoreLine, code: StackPromo | null): StackedCoupons {
  const key = storeLineKey(line);
  const plain: StackedCoupons = {
    subtotal: line.price,
    autoOffers: [],
    teacherDiscount: 0,
    chosen: null,
    chosenError: null,
    chosenAlreadyAuto: false,
    discountAmount: 0,
    payable: line.price,
    lines: [],
  };
  if (!code) return plain;
  const noun = line.kind === "live" ? "live test" : "bundle";
  if (!promoCodeAppliesToItem(code, STORE_PROMO_ITEM[line.kind], line.id)) {
    return { ...plain, chosenError: `This code is not for this ${noun}.` };
  }
  if (code.minPurchaseAmount !== null && line.price < code.minPurchaseAmount) {
    return { ...plain, chosenError: `This code needs a purchase of at least ${rupees(code.minPurchaseAmount)}.` };
  }
  const discount = promoDiscountFor(code, line.price);
  if (discount === null) return { ...plain, chosenError: `This code gives no discount on this ${noun}.` };
  return {
    ...plain,
    chosen: {
      promoCodeId: code.id,
      code: code.code,
      source: "teacher",
      discountAmount: discount,
      eligibleAmount: line.price,
      eligibleKeys: [key],
      replacesAutoOn: [],
      replacesAutoOnKeys: [],
    },
    discountAmount: discount,
    payable: Math.max(0, Math.round((line.price - discount) * 100) / 100),
  };
}

export function priceStoreLines(input: {
  teacherId: number;
  lines: StoreLine[];
  autoCandidates: CourseCouponCandidate[];
  code: StackPromo | null;
}): StackedCoupons {
  const { teacherId, lines } = input;
  const code = input.code?.createdByTeacherId === teacherId ? input.code : null;
  const refused = input.code !== null && code === null ? { chosenError: STORE_CODE_INVALID } : {};

  if (lines.length === 1 && isSoloKind(lines[0].kind)) return { ...priceSolo(lines[0], code), ...refused };

  const stackLines = toStackLines(lines);
  const autoCandidates = input.autoCandidates.filter((c) => c.createdByTeacherId === teacherId);
  const offersOnly = priceCouponStack({ lines: stackLines, autoCandidates, chosen: null });
  if (!code) return { ...offersOnly, ...refused };

  // The typed code may be one of the offers: typing it also covers the tests, which offers never do.
  const withCode = priceCouponStack({
    lines: stackLines,
    autoCandidates: autoCandidates.filter((c) => c.id !== code.id),
    chosen: { source: "teacher", promo: code },
  });
  if (!withCode.chosen) return { ...offersOnly, chosenError: withCode.chosenError };
  if (withCode.discountAmount > offersOnly.discountAmount) return withCode;
  return {
    ...offersOnly,
    chosenAlreadyAuto: true,
    chosenError: offersOnly.autoOffers.some((o) => o.promoCodeId === code.id)
      ? `${code.code} is already applied.`
      : `The offer already on your order saves you as much as ${code.code} or more, so we kept it.`,
  };
}