import {
  PLAN_LIMITS,
  applyLimitOverrides,
  hasLimitOverrides,
  isUnderLimit,
  nextTierFor,
  parseLimitOverrides,
  promoCodeLimitMessage,
  publishLimitMessage,
  sponsorshipLimitMessage,
} from "./planLimits";

describe("planLimits", () => {
  it("matches the agreed plan table", () => {
    expect(PLAN_LIMITS.Free.publish.testSeries).toBe(10);
    expect(PLAN_LIMITS.Starter.publish.course).toBe(25);
    expect(PLAN_LIMITS.Individual.publish.studyNote).toBe(50);
    expect(PLAN_LIMITS.Business.publish.bundle).toBeNull();
    expect([PLAN_LIMITS.Free.activePromoCodes, PLAN_LIMITS.Starter.activePromoCodes, PLAN_LIMITS.Individual.activePromoCodes, PLAN_LIMITS.Business.activePromoCodes]).toEqual([0, 3, 10, null]);
    expect([PLAN_LIMITS.Free.sponsorshipsPerMonth, PLAN_LIMITS.Starter.sponsorshipsPerMonth, PLAN_LIMITS.Individual.sponsorshipsPerMonth, PLAN_LIMITS.Business.sponsorshipsPerMonth]).toEqual([null, null, null, null]);
    expect([PLAN_LIMITS.Free.aiQuestionsPerDay, PLAN_LIMITS.Starter.aiQuestionsPerDay, PLAN_LIMITS.Individual.aiQuestionsPerDay, PLAN_LIMITS.Business.aiQuestionsPerDay]).toEqual([50, 300, 1000, null]);
    expect(PLAN_LIMITS.Free.expiryPlans).toBeFalse();
    expect(PLAN_LIMITS.Starter.expiryPlans).toBeTrue();
    expect(PLAN_LIMITS.Starter.customDomain).toBeFalse();
    expect(PLAN_LIMITS.Individual.customDomain).toBeTrue();
    expect(PLAN_LIMITS.Individual.brandedApp).toBeFalse();
    expect(PLAN_LIMITS.Business.brandedApp).toBeTrue();
    expect([PLAN_LIMITS.Free.noteThumbnails, PLAN_LIMITS.Starter.noteThumbnails, PLAN_LIMITS.Individual.noteThumbnails, PLAN_LIMITS.Business.noteThumbnails]).toEqual([false, false, true, true]);
    expect(nextTierFor("Starter", (l) => l.noteThumbnails)).toBe("Individual");
  });

  it("treats null as unlimited", () => {
    expect(isUnderLimit(9, 10)).toBeTrue();
    expect(isUnderLimit(10, 10)).toBeFalse();
    expect(isUnderLimit(0, 0)).toBeFalse();
    expect(isUnderLimit(10_000, null)).toBeTrue();
  });

  it("points to the next plan that allows more", () => {
    expect(nextTierFor("Free", (l) => (l.activePromoCodes ?? Infinity) > 0)).toBe("Starter");
    expect(nextTierFor("Starter", (l) => l.customDomain)).toBe("Individual");
    expect(nextTierFor("Business", () => true)).toBeNull();
  });

  it("writes actionable messages", () => {
    expect(publishLimitMessage("Free", "studyNote", 10)).toContain("10 published study notes");
    expect(publishLimitMessage("Free", "studyNote", 10)).toContain("Upgrade to Starter");
    expect(publishLimitMessage("Individual", "course", 50)).toContain("Upgrade to Business");
    expect(promoCodeLimitMessage("Free", 0)).toContain("Starter plan and above");
    expect(promoCodeLimitMessage("Starter", 3)).toContain("Upgrade to Individual");
    expect(sponsorshipLimitMessage("Starter", 10)).toContain("resets on the 1st");
  });

  it("lets an override replace a plan limit, higher or lower", () => {
    const merged = applyLimitOverrides(PLAN_LIMITS.Free, {
      publish: { testSeries: 200 },
      activePromoCodes: null,
      aiQuestionsPerDay: 5,
      expiryPlans: true,
    });
    expect(merged.publish.testSeries).toBe(200);
    expect(merged.publish.course).toBe(10);
    expect(merged.activePromoCodes).toBeNull();
    expect(merged.sponsorshipsPerMonth).toBeNull();
    expect(merged.aiQuestionsPerDay).toBe(5);
    expect(merged.expiryPlans).toBeTrue();

    const capped = applyLimitOverrides(PLAN_LIMITS.Business, { publish: { bundle: 3 }, expiryPlans: false });
    expect(capped.publish.bundle).toBe(3);
    expect(capped.publish.testSeries).toBeNull();
    expect(capped.expiryPlans).toBeFalse();
    expect(PLAN_LIMITS.Business.publish.bundle).toBeNull();
  });

  it("reads stored overrides safely", () => {
    expect(parseLimitOverrides(null)).toEqual({});
    expect(parseLimitOverrides({ activePromoCodes: -1 })).toEqual({});
    expect(parseLimitOverrides({ unknownKey: 1 })).toEqual({});
    expect(parseLimitOverrides({ sponsorshipsPerMonth: null })).toEqual({ sponsorshipsPerMonth: null });
    expect(hasLimitOverrides({})).toBeFalse();
    expect(hasLimitOverrides({ publish: {} })).toBeFalse();
    expect(hasLimitOverrides({ sponsorshipsPerMonth: null })).toBeTrue();
  });

  it("names the account, not the plan, for admin-set limits", () => {
    const msg = publishLimitMessage("Starter", "course", 40, true);
    expect(msg).toContain("Your account allows 40 published courses");
    expect(msg).not.toContain("Upgrade");
    expect(promoCodeLimitMessage("Business", 0, true)).toContain("switched off for your account");
    expect(sponsorshipLimitMessage("Starter", 5, true)).toContain("Your account allows 5");
  });
});
