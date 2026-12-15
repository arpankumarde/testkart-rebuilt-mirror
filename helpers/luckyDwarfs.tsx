import type { SpinSegment } from "../endpoints/spin-win/campaign_GET.schema";
import type { SpinViewState } from "./spinWinViewer";
import { computeSpinDiscount, flatMinimumOrder, formatInZone, SPIN_MAX_DISCOUNT_PERCENT, type SpinCouponStatus } from "./spinWinRules";
import { couponCategoryPhrase } from "./studentCoupons";

/**
 * The cast and display rules for the winter "Pick your lucky dwarf" game.
 * The characters are presentation only: a pick never changes the odds, and the reward always
 * comes from the server.
 */
export const DWARF_IDS = ["dawn", "notely", "tick", "chai", "quill", "atlas", "topper"] as const;
export type DwarfId = (typeof DWARF_IDS)[number];

export const asDwarfId = (value: string | null): DwarfId | undefined => DWARF_IDS.find((id) => id === value);

/** The game page; a dwarf in the link is already picked when it opens. */
export const luckyDwarfPath = (dwarf?: DwarfId) => (dwarf ? `/lucky-dwarf?dwarf=${dwarf}` : "/lucky-dwarf");

export type DwarfProfile = { name: string; role: string; line: string };

export const DWARFS: Record<DwarfId, DwarfProfile> = {
  dawn: { name: "Dawn", role: "The early riser", line: "I light my lantern before the sun is up. Ready when you are!" },
  notely: { name: "Notely", role: "The note-maker", line: "I wrote it all down. Your gift is on page one." },
  tick: { name: "Tick", role: "The timekeeper", line: "Right on time! Shall we open it?" },
  chai: { name: "Chai", role: "The tea-maker", line: "One hot cup, one good gift. That is how winter works." },
  quill: { name: "Quill", role: "The storyteller", line: "Every good story needs a surprise. Here is yours." },
  atlas: { name: "Atlas", role: "The explorer", line: "I carried this one over three snowy mountains." },
  topper: { name: "Topper", role: "The champion", line: "You showed up. That is already half the win!" },
};

type CouponTerms = {
  value: number;
  code: string;
  validTill: string;
  /** Percent of the eligible order the coupon can never pass. */
  cap?: number;
  minOrder?: number;
  maxDiscount?: number | null;
  /** What it works on, as a phrase: "test series, courses and study notes". */
  covers?: string;
  status?: SpinCouponStatus;
};

export type DwarfReward =
  | ({ kind: "percent" } & CouponTerms)
  | ({ kind: "flat" } & CouponTerms)
  | { kind: "rare"; title: string; note: string };

export type DwarfCoupon = Exclude<DwarfReward, { kind: "rare" }>;

const rupeeFormat = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
export const rupees = (amount: number) => `₹${rupeeFormat.format(amount)}`;

export const rewardTitle = (reward: DwarfReward) =>
  reward.kind === "rare" ? reward.title : reward.kind === "percent" ? `${reward.value}% off` : `${rupees(reward.value)} off`;

/** What a coupon saves on a cart of eligible items, by the same rule checkout uses. */
export function rewardSaving(reward: DwarfCoupon, cart: number): number {
  const result = computeSpinDiscount(
    {
      discountType: reward.kind === "percent" ? "percentage" : "flat",
      discountValue: reward.value,
      minOrderValue: reward.minOrder ?? 0,
      maxDiscountAmount: reward.maxDiscount ?? null,
      maxDiscountPercent: reward.cap ?? SPIN_MAX_DISCOUNT_PERCENT,
      eligibleCategories: ["test_series"],
    },
    [{ type: "test", id: 0, price: cart }]
  );
  return result.ok ? result.discount : 0;
}

export function rewardRule(reward: DwarfCoupon): string {
  const cap = reward.cap ?? SPIN_MAX_DISCOUNT_PERCENT;
  const minOrder = reward.minOrder ?? 0;
  const from = minOrder > 0 ? ` of ${rupees(minOrder)} or more` : "";
  if (reward.kind === "percent") {
    return `${reward.value}% off an eligible order${from}${reward.maxDiscount ? `, up to ${rupees(reward.maxDiscount)}` : ""}.`;
  }
  const full = flatMinimumOrder(reward.value, cap);
  if (minOrder >= full) return `${rupees(reward.value)} off an eligible order${from}.`;
  return `Full ${rupees(reward.value)} on orders from ${rupees(full)}. Smaller orders${minOrder > 0 ? ` from ${rupees(minOrder)}` : ""} get ${cap}% off.`;
}

/** The server's stored result as the ticket shows it, or null while its coupon is still to be issued. */
export function dwarfRewardFrom(spin: SpinViewState, campaign: { timezone: string; maxDiscountPercent: number }): DwarfReward | null {
  if (!spin.discountType) {
    return { kind: "rare", title: spin.rewardName, note: "The Testkart team will contact you to arrange your prize." };
  }
  const { coupon } = spin;
  if (!coupon) return null;
  return {
    kind: coupon.discountType === "percentage" ? "percent" : "flat",
    value: coupon.discountValue,
    code: coupon.code,
    validTill: formatInZone(coupon.expiresAt, campaign.timezone),
    cap: campaign.maxDiscountPercent,
    minOrder: coupon.minOrderValue,
    maxDiscount: coupon.maxDiscountAmount,
    covers: couponCategoryPhrase(coupon.eligibleCategories),
    status: coupon.status,
  };
}

export type DwarfPrize = { label: string; detail: string };

/** The prize list of a live campaign, from the rewards that are switched on. */
export const dwarfPrizesFrom = (segments: SpinSegment[], maxDiscountPercent: number): DwarfPrize[] =>
  segments.map((segment) => ({
    label: segment.discountType && segment.discountValue !== null
      ? segment.discountType === "percentage" ? `${segment.discountValue}% off` : `${rupees(segment.discountValue)} off`
      : segment.label,
    detail: prizeDetail(segment, maxDiscountPercent),
  }));

function prizeDetail({ discountType, discountValue, minOrderValue }: SpinSegment, maxDiscountPercent: number): string {
  if (!discountType) return "Very few to be won";
  const minOrder = minOrderValue ?? 0;
  const from = minOrder > 0 ? `On orders of ${rupees(minOrder)} or more` : "";
  if (discountType === "percentage") return from || "On your eligible order";
  const capped = minOrder < flatMinimumOrder(discountValue ?? 0, maxDiscountPercent);
  const cap = `${maxDiscountPercent}% of the order`;
  return !capped ? from : from ? `${from}, up to ${cap}` : `Up to ${cap}`;
}

/** Sample prizes for the examples. The page lists the campaign's own rewards. */
export const DWARF_PRIZES: DwarfPrize[] = [
  { label: "5% off", detail: "On your eligible order" },
  { label: "10% off", detail: "On your eligible order" },
  { label: "18% off", detail: "On your eligible order" },
  { label: "₹50 off", detail: "Up to 18% of the order" },
  { label: "₹100 off", detail: "Up to 18% of the order" },
  { label: "₹200 off", detail: "Up to 18% of the order" },
  { label: "Rare winter prize", detail: "Very few to be won" },
];
