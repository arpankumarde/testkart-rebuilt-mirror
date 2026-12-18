import { dwarfRewardFrom, giftsGone, guestsMayPlay, isPeekPath, openedGreeting, peekSide, sectionDwarf } from "./luckyDwarfs";
import type { SpinViewState } from "./spinWinViewer";

const campaign = { timezone: "Asia/Kolkata", maxDiscountPercent: 18 };

const spin = (over: Partial<SpinViewState> = {}): SpinViewState => ({
  spinId: "1",
  rewardId: 1,
  wheelIndex: 0,
  rewardName: "10% OFF",
  wheelLabel: "10% OFF",
  rewardType: "percentage",
  discountType: "percentage",
  discountValue: 10,
  minOrderValue: 99,
  maxDiscountAmount: null,
  eligibleCategories: ["test_series"],
  expiresAt: new Date("2027-01-05T18:29:00Z"),
  claimStatus: "unclaimed",
  requiresLogin: true,
  coupon: null,
  ...over,
});

describe("dwarfRewardFrom", () => {
  it("shows a guest the terms of their gift without a code", () => {
    const reward = dwarfRewardFrom(spin(), campaign, false);
    expect(reward?.hold).toBe("unclaimed");
    if (reward?.kind !== "percent") throw new Error("Expected a percentage gift");
    expect(reward.value).toBe(10);
    expect(reward.minOrder).toBe(99);
    expect(reward.code).toBeNull();
  });

  it("tells a signed-out visitor when an account has the gift or refused it", () => {
    expect(dwarfRewardFrom(spin({ claimStatus: "claimed" }), campaign, false)?.hold).toBe("claimed");
    expect(dwarfRewardFrom(spin({ claimStatus: "forfeited" }), campaign, false)?.hold).toBe("forfeited");
  });

  it("waits for the coupon of a signed-in student, then shows its code", () => {
    expect(dwarfRewardFrom(spin(), campaign, true)).toBeNull();
    const { discountValue, minOrderValue, maxDiscountAmount, eligibleCategories, expiresAt } = spin();
    const coupon = {
      code: "LUCKY-ABCDEFGH",
      discountType: "percentage" as const,
      discountValue: discountValue ?? 0,
      minOrderValue: minOrderValue ?? 0,
      maxDiscountAmount,
      eligibleCategories,
      expiresAt,
      status: "active" as const,
    };
    const reward = dwarfRewardFrom(spin({ claimStatus: "claimed", requiresLogin: false, coupon }), campaign, true);
    if (reward?.kind !== "percent") throw new Error("Expected a percentage gift");
    expect(reward.code).toBe("LUCKY-ABCDEFGH");
    expect(reward.hold).toBeUndefined();
  });
});

describe("openedGreeting", () => {
  const withCoupon = (status: "active" | "redeemed" | "expired" | "void") =>
    spin({
      claimStatus: "claimed",
      requiresLogin: false,
      coupon: {
        code: "LUCKY-ABCDEFGH",
        discountType: "percentage",
        discountValue: 10,
        minOrderValue: 99,
        maxDiscountAmount: null,
        eligibleCategories: ["test_series"],
        expiresAt: spin().expiresAt,
        status,
      },
    });

  it("reminds a guest to sign in for the gift they opened", () => {
    expect(openedGreeting(spin(), campaign, false)).toEqual({ line: "Your 10% off is waiting!", cta: "Sign in to claim" });
    expect(openedGreeting(spin({ claimStatus: "claimed" }), campaign, false)?.cta).toBe("Sign in to see it");
  });

  it("points a student to a coupon they can still use", () => {
    expect(openedGreeting(withCoupon("active"), campaign, true)).toEqual({ line: "Your 10% off is ready!", cta: "See your coupon" });
  });

  it("has nothing to say once the gift cannot be used", () => {
    for (const status of ["redeemed", "expired", "void"] as const) {
      expect(openedGreeting(withCoupon(status), campaign, true)).withContext(status).toBeNull();
    }
    expect(openedGreeting(spin({ claimStatus: "forfeited" }), campaign, false)).toBeNull();
  });
});

describe("isPeekPath", () => {
  it("covers browsing and student pages", () => {
    for (const path of ["/course", "/mock-test/ssc-cgl", "/study-notes", "/expert", "/student/dashboard", "/student/coupons", "/contact"]) {
      expect(isPeekPath(path)).withContext(path).toBe(true);
    }
  });

  it("stays off the homepage, the game, checkout, sign-in, tests and teacher pages", () => {
    for (const path of ["/", "/lucky-dwarf", "/cart", "/payment/success", "/login", "/signup", "/claim-account", "/student/portal/12", "/live-portal/3", "/sell/courses", "/teacher/dashboard", "/admin"]) {
      expect(isPeekPath(path)).withContext(path).toBe(false);
    }
  });
});

describe("guest play", () => {
  it("keeps the peeking dwarf off the student menu and the phone purchase bar", () => {
    for (const path of ["/student/tests", "/student/courses", "/student/coupons", "/student/wallet", "/student/orders"]) {
      expect(peekSide(path)).withContext(path).not.toBe("left");
    }
    for (const path of ["/course/a", "/mock-test/ssc-cgl", "/study-notes/physics", "/bundles/jee"]) {
      expect(peekSide(path)).withContext(path).not.toBe("bottom");
    }
  });

  it("peeks from different sides across the main pages, the same with a trailing slash", () => {
    expect(new Set(["/course", "/mock-test", "/study-notes"].map(peekSide)).size).toBe(3);
    expect(peekSide("/course/")).toBe(peekSide("/course"));
  });

  it("never puts the same dwarf behind two sections of a page", () => {
    for (const path of ["/course", "/mock-test", "/study-notes"]) {
      const spots = ["live", "liveCourses", "featured", "footer"] as const;
      expect(new Set(spots.map((spot) => sectionDwarf(path, spot))).size).toBe(spots.length);
    }
  });

  type View = Parameters<typeof giftsGone>[0];
  const view = (guests: boolean, viewer: Partial<View["viewer"]>): View => ({
    campaign: { allowGuestSpins: guests, loginRequiredToSpin: !guests } as View["campaign"],
    viewer: { loggedIn: false, role: null, canSpin: false, reason: null, spin: null, ...viewer },
  });

  it("follows the campaign's settings", () => {
    expect(guestsMayPlay({ allowGuestSpins: true, loginRequiredToSpin: false })).toBe(true);
    expect(guestsMayPlay({ allowGuestSpins: true, loginRequiredToSpin: true })).toBe(false);
    expect(guestsMayPlay({ allowGuestSpins: false, loginRequiredToSpin: false })).toBe(false);
  });

  it("does not mistake a guest who must sign in first for sold-out gifts", () => {
    expect(giftsGone(view(false, {}))).toBe(false);
    expect(giftsGone(view(true, {}))).toBe(true);
    expect(giftsGone(view(true, { canSpin: true }))).toBe(false);
    expect(giftsGone(view(true, { spin: spin() }))).toBe(false);
    expect(giftsGone(view(false, { loggedIn: true }))).toBe(true);
  });
});