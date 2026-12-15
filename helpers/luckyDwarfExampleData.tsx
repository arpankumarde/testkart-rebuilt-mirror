import type { OutputType as ActiveCampaign } from "../endpoints/spin-win/active_GET.schema";
import type { OutputType as CampaignView } from "../endpoints/spin-win/campaign_GET.schema";
import { exampleStudentSession } from "./spinWinExampleData";
import { DWARF_REWARD_PRESETS } from "./spinWinRules";
import type { SpinViewCoupon, SpinViewState } from "./spinWinViewer";

/* Fixture data for the lucky dwarf examples only. Not a real campaign, student or code, and the odds are placeholders. */

const starts = new Date("2026-12-24T00:00:00+05:30");
const ends = new Date("2027-01-05T23:59:00+05:30");
const categories = ["test_series", "courses", "study_notes"];

export const dwarfGuest: CampaignView = {
  campaign: {
    slug: "lucky-dwarf-example",
    name: "Winter gifts (example)",
    description: null,
    bannerUrl: null,
    startsAt: starts,
    endsAt: ends,
    timezone: "Asia/Kolkata",
    terms: "Example terms.\nOne gift per student account.\nCoupons work once and cannot be transferred.",
    phase: "active",
    allowGuestSpins: false,
    loginRequiredToSpin: true,
    eligibleCategories: categories,
    couponExpiresAt: ends,
    maxDiscountPercent: 18,
    popupEnabled: false,
    popupDelaySeconds: 0,
  },
  segments: DWARF_REWARD_PRESETS.map((preset, i) => ({
    rewardId: i + 1,
    label: preset.wheelLabel,
    color: "#DCEBFA",
    icon: preset.icon,
    probability: i === 6 ? 1 : 16.5,
    discountType: preset.discountType,
    discountValue: preset.discountValue,
  })),
  viewer: { loggedIn: false, role: null, canSpin: false, reason: "Log in to spin.", spin: null },
};

export const dwarfStudent: CampaignView = {
  ...dwarfGuest,
  viewer: { loggedIn: true, role: "student", canSpin: true, reason: null, spin: null },
};

export const flatGift = (status: SpinViewCoupon["status"] = "active"): SpinViewState => ({
  spinId: "1",
  rewardId: 6,
  wheelIndex: 5,
  rewardName: "₹200 OFF",
  wheelLabel: "₹200 OFF",
  rewardType: "flat",
  discountType: "flat",
  discountValue: 200,
  minOrderValue: null,
  maxDiscountAmount: null,
  eligibleCategories: categories,
  expiresAt: ends,
  claimStatus: "claimed",
  requiresLogin: false,
  coupon: {
    code: "LUCKY-EXAMPLE1",
    discountType: "flat",
    discountValue: 200,
    minOrderValue: 0,
    maxDiscountAmount: null,
    eligibleCategories: categories,
    expiresAt: ends,
    status,
  },
});

export const uncouponedGift: SpinViewState = { ...flatGift(), claimStatus: "unclaimed", coupon: null };

export const rareGift: SpinViewState = {
  ...uncouponedGift,
  rewardId: 7,
  wheelIndex: 6,
  rewardName: "Rare winter prize",
  wheelLabel: "Rare winter prize",
  rewardType: "grand_prize",
  discountType: null,
  discountValue: null,
  claimStatus: "claimed",
};

export const dwarfOpened = (spin: SpinViewState): CampaignView => ({
  ...dwarfStudent,
  viewer: { ...dwarfStudent.viewer, canSpin: false, spin },
});

export const dwarfSoldOut: CampaignView = {
  ...dwarfStudent,
  viewer: { ...dwarfStudent.viewer, canSpin: false, reason: "All spins for this campaign have been used." },
};

/** Answers spin-win/active for both games, with no wheel running. */
export const activeDwarf = (view: CampaignView | null, extra: Partial<ActiveCampaign> = {}) => (request: Request): ActiveCampaign =>
  new URL(request.url, "https://example.test").searchParams.get("game") === "dwarfs" ? { active: view, ...extra } : { active: null };

export const studentSession = exampleStudentSession;
