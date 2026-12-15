import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LuckyDwarfGuide } from "./LuckyDwarfGuide";
import { luckyDwarfPath } from "../helpers/luckyDwarfs";
import { useAuth } from "../helpers/useAuth";
import { useLuckyDwarfCampaign } from "../helpers/useLuckyDwarf";

/** A slow visitor check does not keep her away for longer than this. */
const LONGEST_WAIT_MS = 6000;

/**
 * The homepage's snow princess, shown only while a lucky dwarf campaign is live. `live` comes with
 * the cached homepage data and reserves her place in the first paint. The visitor's own check then
 * decides once whether she walks in, so nothing removes her after she is on screen.
 */
export const LuckyDwarfInvite: React.FC<{ live: boolean }> = ({ live }) => {
  const navigate = useNavigate();
  const { authState } = useAuth();
  // A refetch can return an older cached copy that says no campaign; the visitor's own check decides then.
  const [everLive, setEverLive] = useState(live);
  if (live && !everLive) setEverLive(true);

  const { data, isError } = useLuckyDwarfCampaign(everLive);
  const viewer = data?.active?.viewer;
  const couponStatus = viewer?.spin?.coupon?.status;

  // An admin session in a logged-out browser still sees her, so the team can check the homepage.
  const notStudent = authState.type === "authenticated" && authState.user.role !== "student";
  const ended = !!data && !data.active && !data.studentsOnly;
  const soldOut = !!viewer?.loggedIn && !viewer.canSpin && !viewer.spin;
  const finished = couponStatus === "redeemed" || couponStatus === "expired" || couponStatus === "void";

  const [decision, setDecision] = useState<"show" | "hide" | null>(null);
  if (everLive && decision === null && (notStudent || !!data || isError)) {
    setDecision(notStudent || ended || soldOut || finished ? "hide" : "show");
  }
  useEffect(() => {
    if (!everLive) return;
    const timer = window.setTimeout(() => setDecision((current) => current ?? "show"), LONGEST_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [everLive]);

  if (!everLive || decision === "hide") return null;
  return <LuckyDwarfGuide waiting={decision === null} opened={!!viewer?.spin} onPlay={() => navigate(luckyDwarfPath())} />;
};
