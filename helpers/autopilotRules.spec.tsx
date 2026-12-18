import { nextSendTime, offerCoins, pickVariant, tcoinsLeftToday } from "./autopilotRules";
import { DEFAULT_TCOIN_OFFER_RULE, normalizeAutopilotSettings, tcoinOfferRule } from "./getAutopilotSettings";

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("nextSendTime", () => {
  it("keeps a time inside the 09:00-22:00 IST window", () => {
    const due = new Date("2026-11-14T06:30:00Z"); // 12:00 IST
    expect(nextSendTime(due, 9, 22).toISOString()).toBe(due.toISOString());
  });

  it("moves a night-time send to 09:00 IST the next morning", () => {
    const due = new Date("2026-11-14T18:00:00Z"); // 23:30 IST
    expect(nextSendTime(due, 9, 22).toISOString()).toBe("2026-11-15T03:30:00.000Z");
  });

  it("moves an early-morning send to 09:00 IST the same day", () => {
    const due = new Date("2026-11-14T00:30:00Z"); // 06:00 IST
    expect(nextSendTime(due, 9, 22).toISOString()).toBe("2026-11-14T03:30:00.000Z");
  });
});

describe("pickVariant", () => {
  it("favours the variant that converts better", () => {
    const random = seeded(7);
    let a = 0;
    for (let i = 0; i < 500; i++) {
      const pick = pickVariant(
        [
          { key: "a", sends: 400, conversions: 80 },
          { key: "b", sends: 400, conversions: 20 },
        ],
        random
      );
      if (pick === "a") a++;
    }
    expect(a).toBeGreaterThan(480);
  });

  it("splits traffic when nothing is known yet", () => {
    const random = seeded(11);
    let a = 0;
    for (let i = 0; i < 1000; i++) {
      if (pickVariant([{ key: "a", sends: 0, conversions: 0 }, { key: "b", sends: 0, conversions: 0 }], random) === "a") a++;
    }
    expect(a).toBeGreaterThan(400);
    expect(a).toBeLessThan(600);
  });
});

describe("offerCoins", () => {
  const base = { marginShare: 0.5, redeemPercent: 10, maxRedeem: 200, budgetLeftRupees: 500 };

  it("is limited by what checkout lets the student redeem", () => {
    expect(offerCoins({ ...base, takeRupees: 27, cartRupees: 99 })).toBe(9);
  });

  it("is limited by Testkart's share on a large cart", () => {
    expect(offerCoins({ ...base, takeRupees: 140, cartRupees: 999 })).toBe(70);
  });

  it("offers nothing when the budget is spent or the value is tiny", () => {
    expect(offerCoins({ ...base, takeRupees: 140, cartRupees: 999, budgetLeftRupees: 3 })).toBe(0);
    expect(offerCoins({ ...base, takeRupees: 6, cartRupees: 30 })).toBe(0);
  });
});

describe("tcoinsLeftToday", () => {
  const base = { sharedLimit: 500, givenByPlaybook: 80, givenByAll: 200 };

  it("gives nothing when the playbook's Tcoins are off", () => {
    expect(tcoinsLeftToday({ ...base, rule: { enabled: false, dailyLimit: null } })).toBe(0);
    expect(tcoinsLeftToday({ ...base, rule: { enabled: false, dailyLimit: 400 } })).toBe(0);
  });

  it("uses only the shared limit when the playbook has none of its own", () => {
    expect(tcoinsLeftToday({ ...base, rule: { enabled: true, dailyLimit: null } })).toBe(300);
  });

  it("stops at the smaller of the playbook's limit and the shared limit", () => {
    expect(tcoinsLeftToday({ ...base, rule: { enabled: true, dailyLimit: 100 } })).toBe(20);
    expect(tcoinsLeftToday({ ...base, givenByAll: 490, rule: { enabled: true, dailyLimit: 100 } })).toBe(10);
  });

  it("never goes below zero after a limit is lowered", () => {
    expect(tcoinsLeftToday({ ...base, rule: { enabled: true, dailyLimit: 50 } })).toBe(0);
  });
});

describe("Tcoin offer settings", () => {
  it("keeps playbooks as they were until a rule is saved", () => {
    expect(tcoinOfferRule(normalizeAutopilotSettings({}), "cart_abandoned")).toEqual(DEFAULT_TCOIN_OFFER_RULE);
  });

  it("survives being saved and read back", () => {
    const tcoinOffers = { cart_abandoned: { enabled: false, dailyLimit: 150 }, free_to_paid: { enabled: true, dailyLimit: null } };
    const saved = normalizeAutopilotSettings({ tcoinOffers });
    expect(normalizeAutopilotSettings(JSON.parse(JSON.stringify(saved))).tcoinOffers).toEqual(tcoinOffers);
  });
});