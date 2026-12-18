import type { OutputType as CampaignView, SpinSegment } from "../endpoints/spin-win/campaign_GET.schema";
import type { SpinViewState } from "./spinWinViewer";
import { computeSpinDiscount, flatMinimumOrder, formatInZone, SPIN_MAX_DISCOUNT_PERCENT, type SpinCouponStatus } from "./spinWinRules";
import { couponCategoryPhrase } from "./studentCoupons";
import { isWinterSitePath } from "./winterTheme";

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

/** Buying, signing in and the teacher pages, where an invitation to play would get in the way. */
const NO_PEEK_PATH = /^\/(cart|order|login|signup|claim-account|verify-mobile|sell|teacher|admin)/;

/** Pages where the peeking dwarf invites visitors to play: the winter site layer's, less NO_PEEK_PATH. */
export const isPeekPath = (pathname: string) => isWinterSitePath(pathname) && !NO_PEEK_PATH.test(pathname);

export type PeekSide = "left" | "right" | "bottom";

/** Sections a dwarf can pop up from behind: live and Featured cards, the student dashboard's figures and the footer. */
const SECTION_SPOTS = ["live", "featured", "liveCourses", "dashboard", "footer"] as const;

/** Cards a row needs before a dwarf can hold on to its far end. */
export const PEEK_ROW_MIN = 3;
export type SectionSpot = (typeof SECTION_SPOTS)[number];

/** The main menu's pages, set by hand so that neighbours differ. */
const PEEK_SIDES: Record<string, PeekSide> = {
  "/course": "left",
  "/mock-test": "bottom",
  "/study-notes": "right",
  "/expert": "left",
  "/bundles": "bottom",
  "/student/dashboard": "bottom",
};

/** Product pages, whose purchase bar covers the bottom edge on phones. */
const PURCHASE_PATH = /^\/(course|mock-test|study-notes|bundles)\/./;

const pathNumber = (pathname: string) => [...pathname].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9973, 7);

/** The screen edge the peeking dwarf leans in from: the same on every visit to a page. */
export function peekSide(pathname: string): PeekSide {
  const path = pathname.replace(/\/+$/, "");
  if (PEEK_SIDES[path]) return PEEK_SIDES[path];
  // The student area has its menu down the left.
  const sides: PeekSide[] = path.startsWith("/student/")
    ? ["right", "bottom"]
    : PURCHASE_PATH.test(path)
      ? ["left", "right"]
      : ["left", "right", "bottom"];
  return sides[pathNumber(path) % sides.length];
}

/** Chai has the screen edges, so the others share the sections. A page's sections get different dwarfs. */
const SECTION_DWARFS: DwarfId[] = ["notely", "tick", "quill", "atlas", "topper", "dawn"];

export const sectionDwarf = (pathname: string, spot: SectionSpot): DwarfId =>
  SECTION_DWARFS[(pathNumber(pathname.replace(/\/+$/, "")) + SECTION_SPOTS.indexOf(spot)) % SECTION_DWARFS.length];

export const DWARFS: Record<DwarfId, DwarfProfile> = {
  dawn: { name: "Dawn", role: "The early riser", line: "I light my lantern before the sun is up. Ready when you are!" },
  notely: { name: "Notely", role: "The note-maker", line: "I wrote it all down. Your gift is on page one." },
  tick: { name: "Tick", role: "The timekeeper", line: "Right on time! Shall we open it?" },
  chai: { name: "Chai", role: "The tea-maker", line: "One hot cup, one good gift. That is how winter works." },
  quill: { name: "Quill", role: "The storyteller", line: "Every good story needs a surprise. Here is yours." },
  atlas: { name: "Atlas", role: "The explorer", line: "I carried this one over three snowy mountains." },
  topper: { name: "Topper", role: "The champion", line: "You showed up. That is already half the win!" },
};

/**
 * Why a signed-out visitor's gift shows no coupon code: it is waiting for them to sign in, an
 * account has it, or the account they signed in to had already opened its one gift.
 */
export type GiftHold = "unclaimed" | "claimed" | "forfeited";

type CouponTerms = {
  value: number;
  /** Null while the gift is on hold. */
  code: string | null;
  validTill: string;
  /** Percent of the eligible order the coupon can never pass. */
  cap?: number;
  minOrder?: number;
  maxDiscount?: number | null;
  /** What it works on, as a phrase: "test series, courses and study notes". */
  covers?: string;
  status?: SpinCouponStatus;
  hold?: GiftHold;
};

export type DwarfReward =
  | ({ kind: "percent" } & CouponTerms)
  | ({ kind: "flat" } & CouponTerms)
  | { kind: "rare"; title: string; note: string; hold?: GiftHold };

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

/**
 * The server's stored result as the ticket shows it. A signed-out visitor's gift comes back on
 * hold, without a code; a signed-in student's is null while its coupon is still to be issued.
 */
export function dwarfRewardFrom(
  spin: SpinViewState,
  campaign: { timezone: string; maxDiscountPercent: number },
  signedIn: boolean
): DwarfReward | null {
  const hold = signedIn ? undefined : (spin.claimStatus as GiftHold);
  if (!spin.discountType) {
    const note = "The Testkart team will contact you to arrange your prize.";
    return { kind: "rare", title: spin.rewardName, note: hold === "unclaimed" ? `Sign in to claim it. ${note}` : note, hold };
  }
  const { coupon } = spin;
  if (!coupon && !hold) return null;
  const terms = coupon ?? spin;
  return {
    kind: terms.discountType === "percentage" ? "percent" : "flat",
    value: terms.discountValue ?? 0,
    code: coupon?.code ?? null,
    validTill: formatInZone(terms.expiresAt, campaign.timezone),
    cap: campaign.maxDiscountPercent,
    minOrder: terms.minOrderValue ?? 0,
    maxDiscount: terms.maxDiscountAmount,
    covers: couponCategoryPhrase(terms.eligibleCategories),
    status: coupon?.status,
    hold,
  };
}

export type DwarfGreeting = { line: string; cta: string };

export const INVITE_GREETING: DwarfGreeting = { line: "I have a gift for you!", cta: "Pick your dwarf" };

/** What the princess says to a visitor who has opened their gift, or null once it can no longer be used. */
export function openedGreeting(
  spin: SpinViewState,
  campaign: { timezone: string; maxDiscountPercent: number },
  signedIn: boolean
): DwarfGreeting | null {
  const reward = dwarfRewardFrom(spin, campaign, signedIn);
  if (!reward) return { line: "Your gift is waiting!", cta: "Get your coupon" };
  if (reward.hold === "forfeited") return null;
  if (reward.hold === "claimed") return { line: "Your gift is saved!", cta: "Sign in to see it" };
  const gift = reward.kind === "rare" ? "prize" : rewardTitle(reward);
  if (reward.hold === "unclaimed") return { line: `Your ${gift} is waiting!`, cta: "Sign in to claim" };
  if (reward.kind === "rare") return { line: "You won a rare prize!", cta: "See your prize" };
  if (reward.status === "redeemed" || reward.status === "expired" || reward.status === "void") return null;
  return { line: `Your ${gift} is ready!`, cta: "See your coupon" };
}

/** Whether a gift can be opened first and signed in for afterwards. */
export const guestsMayPlay = (campaign: Pick<CampaignView["campaign"], "allowGuestSpins" | "loginRequiredToSpin">) =>
  campaign.allowGuestSpins && !campaign.loginRequiredToSpin;

/** Whether this visitor may play but no gift is left for them. */
export const giftsGone = ({ campaign, viewer }: Pick<CampaignView, "campaign" | "viewer">) =>
  (viewer.loggedIn || guestsMayPlay(campaign)) && !viewer.canSpin && !viewer.spin;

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
