import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { LuckyDwarfGame } from "./LuckyDwarfGame";
import type { OutputType as CampaignView } from "../endpoints/spin-win/campaign_GET.schema";
import { asDwarfId, dwarfPrizesFrom, dwarfRewardFrom, giftsGone, guestsMayPlay, luckyDwarfPath, type DwarfId } from "../helpers/luckyDwarfs";
import { luckyGiftError, useOpenLuckyGift } from "../helpers/useLuckyDwarf";
import { shopPathFor } from "../helpers/useSpinWin";

const COUPONS_PATH = "/student/coupons";

/* The pick is only part of the story, so it is remembered in this browser and not on the server. */
const pickKey = (slug: string) => `tk_lucky_dwarf_${slug}`;

function rememberedPick(slug: string): DwarfId | undefined {
  try {
    return asDwarfId(window.localStorage.getItem(pickKey(slug)));
  } catch {
    return undefined;
  }
}

function rememberPick(slug: string, dwarf: DwarfId) {
  try {
    window.localStorage.setItem(pickKey(slug), dwarf);
  } catch {
    // Storage unavailable: a returning student just sees a different dwarf beside the same gift.
  }
}

const endsLabel = (campaign: CampaignView["campaign"]) =>
  `Ends ${new Intl.DateTimeFormat("en-IN", {
    timeZone: campaign.timezone,
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(campaign.endsAt))}`;

/**
 * The game connected to a live campaign. Mount it with a key per account: it reads whether the
 * student already has a gift once, so opening one here keeps its reveal on screen.
 */
export const LuckyDwarfPlay: React.FC<{ view: CampaignView; userId: number | null }> = ({ view, userId }) => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { campaign, segments, viewer } = view;
  const open = useOpenLuckyGift(campaign, userId);
  const [start] = useState(() => {
    const reward = viewer.spin ? dwarfRewardFrom(viewer.spin, campaign, viewer.loggedIn) : null;
    const linked = asDwarfId(params.get("dwarf"));
    return {
      reward: reward ?? undefined,
      dwarf: reward ? rememberedPick(campaign.slug) : linked,
      soldOut: giftsGone(view),
    };
  });
  /** Signing in brings the visitor back here, where the server has moved their gift to the account. */
  const signInAt = (page: "login" | "signup") => (dwarf: DwarfId) =>
    navigate(`/${page}?redirectTo=${encodeURIComponent(luckyDwarfPath(dwarf))}`);

  return (
    <LuckyDwarfGame
      signedIn={viewer.loggedIn}
      guestPlay={guestsMayPlay(campaign)}
      giftRefused={viewer.guestSpinRefused}
      endsLabel={endsLabel(campaign)}
      initialDwarf={start.dwarf}
      existingReward={start.reward}
      closed={start.soldOut}
      closedNote="All of this winter's gifts have been handed out."
      prizes={dwarfPrizesFrom(segments, campaign.maxDiscountPercent)}
      terms={campaign.terms}
      describeError={luckyGiftError}
      onOpen={async (dwarf) => {
        const reward = await open();
        rememberPick(campaign.slug, dwarf);
        return reward;
      }}
      onSignIn={signInAt("login")}
      onSignUp={signInAt("signup")}
      onShop={() => navigate(shopPathFor(campaign.eligibleCategories))}
      onMyCoupons={() => navigate(COUPONS_PATH)}
    />
  );
};
