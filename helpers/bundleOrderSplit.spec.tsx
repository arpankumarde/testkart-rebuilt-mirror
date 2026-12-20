import { splitBundlePrice } from "./bundleOrderSplit";

const paise = (values: number[]) => values.reduce((sum, v) => sum + Math.round(v * 100), 0);

describe("splitBundlePrice", () => {
  it("shares price and discount by what each item sells for", () => {
    expect(splitBundlePrice(300, 30, [100, 200])).toEqual([
      { price: 100, discount: 10 },
      { price: 200, discount: 20 },
    ]);
  });

  it("adds up to the paisa and never discounts an item below zero", () => {
    const weights = [...Array(56)].map((_, i) => (i * 37) % 11);
    for (const [price, discount] of [[4999, 0], [87, 13.37], [9, 8.99], [19, 19], [0.05, 0.03]]) {
      const parts = splitBundlePrice(price, discount, weights);
      expect(paise(parts.map((p) => p.price))).toBe(Math.round(price * 100));
      expect(paise(parts.map((p) => p.discount))).toBe(Math.round(discount * 100));
      expect(parts.every((p) => p.discount >= 0 && p.discount <= p.price)).toBe(true);
    }
  });

  it("shares equally when every item is free on its own", () => {
    expect(splitBundlePrice(10, 0, [0, 0]).map((p) => p.price)).toEqual([5, 5]);
  });

  it("handles a free bundle and an empty one", () => {
    expect(splitBundlePrice(0, 0, [10, 20])).toEqual([{ price: 0, discount: 0 }, { price: 0, discount: 0 }]);
    expect(splitBundlePrice(100, 0, [])).toEqual([]);
  });
});