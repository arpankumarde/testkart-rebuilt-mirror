import type { StackPromo } from "./cartCouponStack";
import type { CourseCouponCandidate } from "./courseCouponOffer";
import {
  onStorePlan,
  priceStoreLines,
  STORE_CODE_INVALID,
  STORE_PLAN_GONE,
  storeBasketProblem,
  storeLineKey,
  type StoreLine,
} from "./storeCheckoutPricing";

const TEACHER = 7;

const code = (overrides: Partial<StackPromo> = {}): StackPromo => ({
  id: 3,
  code: "VIP40",
  discountType: "percentage",
  discountValue: 40,
  minPurchaseAmount: null,
  maxDiscountAmount: null,
  appliesTo: "all",
  targetItemIds: null,
  createdByTeacherId: TEACHER,
  ...overrides,
});

const offer = (overrides: Partial<CourseCouponCandidate> = {}): CourseCouponCandidate => ({
  id: 1,
  code: "NOTES20",
  discountType: "percentage",
  discountValue: 20,
  minPurchaseAmount: null,
  maxDiscountAmount: null,
  appliesTo: "all",
  targetItemIds: null,
  createdByTeacherId: TEACHER,
  validFrom: new Date(0),
  validUntil: null,
  ...overrides,
});

const test: StoreLine = { kind: "test", id: 10, teacherId: TEACHER, price: 200 };
const notes: StoreLine = { kind: "notes", id: 20, teacherId: TEACHER, price: 100 };
const bundle: StoreLine = { kind: "bundle", id: 30, teacherId: TEACHER, price: 999 };
const live: StoreLine = { kind: "live", id: 40, teacherId: TEACHER, price: 50 };

const price = (lines: StoreLine[], promo: StackPromo | null = null, autoCandidates: CourseCouponCandidate[] = []) =>
  priceStoreLines({ teacherId: TEACHER, lines, autoCandidates, code: promo });

describe("storeBasketProblem", () => {
  it("lets tests, courses and notes be paid for together", () => {
    expect(storeBasketProblem([test, notes])).toBeNull();
  });

  it("keeps bundles and live tests on their own, and refuses an empty or repeated basket", () => {
    expect(storeBasketProblem([bundle])).toBeNull();
    expect(storeBasketProblem([bundle, notes])).toContain("on their own");
    expect(storeBasketProblem([live, test])).toContain("on their own");
    expect(storeBasketProblem([test, test])).toContain("twice");
    expect(storeBasketProblem([])).toContain("empty");
  });
});

describe("priceStoreLines", () => {
  it("takes a code off the picked plan's price", () => {
    const plan = { id: 5, months: 3, price: 60, discountPrice: 50 };
    const line = onStorePlan({ ...notes, accessMonths: null, problem: null }, 5, [plan]);
    expect(price([line], code()).payable).toBe(30);
  });

  it("takes the teacher's code off the cart, shared across the items", () => {
    const result = price([test, notes], code());
    expect(result.discountAmount).toBe(120);
    expect(result.payable).toBe(180);
    expect(result.lines.find((l) => l.key === storeLineKey(test))?.chosenDiscount).toBe(80);
    expect(result.lines.find((l) => l.key === storeLineKey(notes))?.chosenDiscount).toBe(40);
  });

  it("refuses a Testkart code and another teacher's code, on a cart, a bundle and a live test", () => {
    for (const createdByTeacherId of [null, 99]) {
      for (const lines of [[test, notes], [bundle], [live]]) {
        const result = price(lines, code({ createdByTeacherId }));
        expect(result.chosen).toBeNull();
        expect(result.discountAmount).toBe(0);
        expect(result.chosenError).toBe(STORE_CODE_INVALID);
      }
    }
  });

  it("ignores another teacher's automatic offer", () => {
    expect(price([notes], null, [offer({ createdByTeacherId: 99 })]).discountAmount).toBe(0);
  });

  it("applies the teacher's own offer to notes by itself, not to tests", () => {
    const result = price([test, notes], null, [offer()]);
    expect(result.discountAmount).toBe(20);
    expect(result.payable).toBe(280);
  });

  it("covers the tests too when the student types the offer's code", () => {
    const result = price([test, notes], code({ id: 1, code: "NOTES20", discountValue: 20 }), [offer()]);
    expect(result.chosen?.code).toBe("NOTES20");
    expect(result.autoOffers).toEqual([]);
    expect(result.discountAmount).toBe(60);
  });

  it("keeps the offer when the typed code saves no more", () => {
    const smaller = price([notes], code({ code: "SMALL5", discountValue: 5 }), [offer()]);
    expect(smaller.discountAmount).toBe(20);
    expect(smaller.chosen).toBeNull();
    expect(smaller.chosenAlreadyAuto).toBe(true);
    expect(price([notes], code({ id: 1, code: "NOTES20", discountValue: 20 }), [offer()]).chosenError).toBe("NOTES20 is already applied.");
  });

  it("prices a code on a bundle with its cap, minimum and scope", () => {
    expect(price([bundle], code({ maxDiscountAmount: 100 })).payable).toBe(899);
    expect(price([bundle], code({ appliesTo: "bundles", targetItemIds: [30] })).discountAmount).toBe(399.6);
    expect(price([bundle], code({ appliesTo: "bundles", targetItemIds: [31] })).chosenError).toBe("This code is not for this bundle.");
    expect(price([bundle], code({ appliesTo: "tests" })).discountAmount).toBe(0);
    expect(price([bundle], code({ minPurchaseAmount: 1000 })).chosenError).toContain("at least");
  });

  it("never takes a live test below zero", () => {
    const result = price([live], code({ discountType: "fixed", discountValue: 500 }));
    expect(result.discountAmount).toBe(50);
    expect(result.payable).toBe(0);
  });

  it("leaves the price alone when the code does not cover the cart", () => {
    const result = price([test], code({ appliesTo: "courses" }));
    expect(result.payable).toBe(200);
    expect(result.chosenError).toContain("not valid");
  });
});

describe("onStorePlan", () => {
  const item = { ...notes, accessMonths: 12, problem: null as string | null };
  const plans = [
    { id: 5, months: 3, price: 60, discountPrice: 50 },
    { id: 6, months: null, price: 300, discountPrice: null },
  ];

  it("keeps the item's own price and length without a plan", () => {
    expect(onStorePlan(item, null, plans)).toEqual({ ...item, planId: null });
  });

  it("sells the picked plan at its price and length", () => {
    expect(onStorePlan(item, 5, plans)).toEqual({ ...item, planId: 5, price: 50, accessMonths: 3 });
    expect(onStorePlan(item, 6, plans)).toEqual({ ...item, planId: 6, price: 300, accessMonths: null });
  });

  it("ignores a discount that is not below the price", () => {
    expect(onStorePlan(item, 7, [{ id: 7, months: 1, price: 40, discountPrice: 40 }]).price).toBe(40);
  });

  it("refuses a plan this item does not have, or one with no price", () => {
    expect(onStorePlan(item, 99, plans)).toEqual({ ...item, planId: 99, problem: STORE_PLAN_GONE });
    expect(onStorePlan(item, 8, [{ id: 8, months: 1, price: 0, discountPrice: null }]).problem).toBe(STORE_PLAN_GONE);
  });

  it("keeps an earlier problem", () => {
    const owned = { ...item, problem: "You already have this study note." };
    expect(onStorePlan(owned, 5, plans)).toEqual({ ...owned, planId: 5 });
  });
});