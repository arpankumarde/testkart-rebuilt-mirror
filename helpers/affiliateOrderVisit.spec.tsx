import { affiliateOrderVisit } from "./affiliateOrderVisit";

const TOKEN = "app_token-0123456789abcdefghijklmnop";
const DAY = 86400000;

type Condition = [string, string, unknown];

/** Records the conditions of the one lookup and answers it with the given row. */
const lookup = (row: { token: string } | undefined, fail = false) => {
  const conditions: Condition[] = [];
  const query = {
    innerJoin: () => query,
    select: () => query,
    where: (...condition: Condition) => {
      conditions.push(condition);
      return query;
    },
    executeTakeFirst: async () => {
      if (fail) throw new Error("database down");
      return row;
    },
  };
  const selectFrom = jasmine.createSpy("selectFrom").and.returnValue(query);
  return { conditions, selectFrom, executor: { selectFrom } as unknown as Parameters<typeof affiliateOrderVisit>[2] };
};

const checkout = (headers: Record<string, string> = {}) =>
  new Request("https://example.test/_api/payment/payu/initiate", { method: "POST", headers });

describe("affiliateOrderVisit", () => {
  it("stores the app header's token under the same 30-day and self-referral conditions as the cookie", async () => {
    const { conditions, executor } = lookup({ token: TOKEN });
    expect(await affiliateOrderVisit(checkout({ "X-Affiliate-Visit": TOKEN }), 7, executor)).toEqual({
      affiliateVisitToken: TOKEN,
    });
    expect(conditions[0]).toEqual(["affiliateVisits.token", "=", TOKEN]);
    expect(conditions[1].slice(0, 2)).toEqual(["affiliateVisits.clickedAt", ">"]);
    expect(Math.abs(Date.now() - 30 * DAY - (conditions[1][2] as Date).getTime())).toBeLessThan(5000);
    expect(conditions[2]).toEqual(["affiliateLinks.studentId", "!=", 7]);
  });

  it("stores nothing for a token the lookup refuses", async () => {
    const { executor } = lookup(undefined);
    expect(await affiliateOrderVisit(checkout({ "X-Affiliate-Visit": TOKEN }), 7, executor)).toEqual({});
  });

  it("does not look anything up for older app builds", async () => {
    const { selectFrom, executor } = lookup({ token: TOKEN });
    expect(await affiliateOrderVisit(checkout({ Authorization: "Bearer x" }), 7, executor)).toEqual({});
    expect(selectFrom).not.toHaveBeenCalled();
  });

  it("never blocks checkout when the lookup fails", async () => {
    spyOn(console, "warn");
    const { executor } = lookup(undefined, true);
    expect(await affiliateOrderVisit(checkout({ "X-Affiliate-Visit": TOKEN }), 7, executor)).toEqual({});
  });
});
