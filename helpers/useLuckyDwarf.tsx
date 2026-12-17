import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSpinWinActive, type OutputType as ActiveCampaign } from "../endpoints/spin-win/active_GET.schema";
import { postSpinWinClaim } from "../endpoints/spin-win/claim_POST.schema";
import { postSpinWinSpin } from "../endpoints/spin-win/spin_POST.schema";
import type { OutputType as CampaignView } from "../endpoints/spin-win/campaign_GET.schema";
import { dwarfRewardFrom, type DwarfReward } from "./luckyDwarfs";
import { useAuth } from "./useAuth";
import { SPIN_WIN_KEYS } from "./useSpinWin";

/** Kept per account, so a login or logout never shows someone else's gift. */
const dwarfKey = (userId: number | null) => [...SPIN_WIN_KEYS.active, "dwarfs", userId ?? "guest"] as const;

/**
 * The live lucky dwarf campaign as this visitor sees it. It waits for the session check, so a
 * student's gift and coupon code are never cached as a guest's.
 */
export function useLuckyDwarfCampaign(enabled = true) {
  const { authState } = useAuth();
  const userId = authState.type === "authenticated" ? authState.user.id : null;
  const query = useQuery({
    queryKey: dwarfKey(userId),
    queryFn: () => getSpinWinActive({ game: "dwarfs" }),
    enabled: enabled && authState.type !== "loading",
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  return { ...query, userId };
}

/**
 * Opens the visitor's one gift. The server decides it, and repeating the call returns the same
 * one. Signed out, the gift comes back on hold until they sign in.
 */
export function useOpenLuckyGift(campaign: CampaignView["campaign"], userId: number | null) {
  const queryClient = useQueryClient();
  const signedIn = userId !== null;
  return useCallback(async (): Promise<DwarfReward> => {
    let { spin } = await postSpinWinSpin({ slug: campaign.slug });
    // A gift recorded without its coupon, because an earlier request was cut off, gets it now.
    if (!dwarfRewardFrom(spin, campaign, signedIn)) {
      const claim = await postSpinWinClaim({ slug: campaign.slug });
      if (claim.spin) spin = claim.spin;
    }
    const reward = dwarfRewardFrom(spin, campaign, signedIn);
    if (!reward) throw new Error("The coupon was not issued.");
    queryClient.setQueryData<ActiveCampaign>(dwarfKey(userId), (current) =>
      current?.active
        ? { ...current, active: { ...current.active, viewer: { ...current.active.viewer, canSpin: false, reason: null, spin } } }
        : current
    );
    if (signedIn) queryClient.invalidateQueries({ queryKey: SPIN_WIN_KEYS.myCoupons });
    return reward;
  }, [campaign, queryClient, signedIn, userId]);
}

const GAME_WORDING: [RegExp, string][] = [
  [/not live/i, "The winter gift game has just closed, so this gift cannot be opened."],
  [/all spins/i, "All of this winter's gifts have been handed out."],
  [/log in/i, "Your login has ended. Refresh the page and log in again to open your gift."],
  [/no rewards/i, "The gifts are being restocked. Please try again later; your key is safe."],
];

/** The engine speaks about spins; students playing this game should not have to. */
export function luckyGiftError(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  return (
    GAME_WORDING.find(([pattern]) => pattern.test(message))?.[1] ??
    "The gift did not open. If a reward was already recorded for you, trying again brings back the same one."
  );
}
