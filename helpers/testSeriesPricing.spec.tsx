import { nextSeriesDiscount, seriesDiscountError } from "./testSeriesPricing";
import { schema as updateSchema } from "../endpoints/teacher/tests/update_POST.schema";
import { schema as createSchema } from "../endpoints/teacher/tests/create_POST.schema";

describe("nextSeriesDiscount", () => {
  it("clears a stored discount when the price becomes 0", () => {
    expect(nextSeriesDiscount(0, undefined, "149.00")).toBeNull();
    expect(nextSeriesDiscount(0, 0, "149.00")).toBeNull();
  });

  it("keeps the stored discount when the request leaves it out", () => {
    expect(nextSeriesDiscount(299, undefined, "149.00")).toBe(149);
    expect(nextSeriesDiscount(299, undefined, null)).toBeNull();
  });

  it("takes the requested discount, null included", () => {
    expect(nextSeriesDiscount(299, 99, "149.00")).toBe(99);
    expect(nextSeriesDiscount(299, null, "149.00")).toBeNull();
  });
});

describe("seriesDiscountError", () => {
  it("accepts no discount or one strictly between 0 and the price", () => {
    expect(seriesDiscountError(299, null)).toBeNull();
    expect(seriesDiscountError(299, 149)).toBeNull();
    expect(seriesDiscountError(0, 0)).toBeNull();
  });

  it("refuses a discount of 0, one at or above the price, or one on a free series", () => {
    expect(seriesDiscountError(29, 0)).not.toBeNull();
    expect(seriesDiscountError(99, 99)).not.toBeNull();
    expect(seriesDiscountError(120, nextSeriesDiscount(120, undefined, "149.00"))).not.toBeNull();
    expect(seriesDiscountError(0, 149)).not.toBeNull();
  });
});

describe("test series schemas", () => {
  const update = { testId: 1, title: "UP Police SI", description: "Five full mock tests" };
  const create = { title: "UP Police SI", description: "Five full mock tests", language: "Hindi" };

  it("report a bad discount on the discount field", () => {
    for (const result of [
      updateSchema.safeParse({ ...update, price: 29, discountPrice: 0 }),
      createSchema.safeParse({ ...create, price: 99, discountPrice: 99 }),
    ]) {
      expect(result.success).toBeFalse();
      expect(result.error?.issues[0].path).toEqual(["discountPrice"]);
    }
  });

  it("accept a valid discount and a free series", () => {
    expect(updateSchema.safeParse({ ...update, price: 299, discountPrice: 149 }).success).toBeTrue();
    expect(createSchema.safeParse({ ...create, price: 0, isFree: true, discountPrice: 0 }).success).toBeTrue();
  });
});