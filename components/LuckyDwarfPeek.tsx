import React, { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { DwarfArt } from "./DwarfArt";
import { luckyDwarfPath, peekSide, type PeekSide } from "../helpers/luckyDwarfs";
import { useDwarfInvite, useSectionDwarfUp } from "../helpers/useDwarfPeek";
import styles from "./LuckyDwarfPeek.module.css";

const GREETED_KEY = "tk_lucky_dwarf_greeted";

function alreadyGreeted(): boolean {
  try {
    return window.sessionStorage.getItem(GREETED_KEY) === "1";
  } catch {
    return false;
  }
}

type ViewProps = { side: PeekSide; greet: boolean; away?: boolean; onPlay: () => void };

/**
 * Santa-like Chai leaning in from a screen edge. His bubble opens by itself only when `greet` is
 * set, otherwise on hover or focus. `away` ducks him back out of sight.
 */
export const LuckyDwarfPeekView: React.FC<ViewProps> = ({ side, greet, away = false, onPlay }) => (
  <button
    type="button"
    className={[styles.peek, styles[side], greet ? styles.greet : "", away ? styles.away : ""].filter(Boolean).join(" ")}
    onClick={onPlay}
    aria-label="I have a gift for you! Pick your dwarf"
  >
    <span className={styles.bubble} aria-hidden="true">
      <span className={styles.line}>I have a gift for you!</span>
      <span className={styles.cta}>
        Pick your dwarf
        <ArrowRight size={14} />
      </span>
    </span>
    <span className={styles.window}>
      <span className={styles.lean}>
        <DwarfArt id="chai" mood="chosen" withGift={false} className={styles.santa} />
      </span>
    </span>
  </button>
);

const Greeting: React.FC<{ side: PeekSide; onPlay: () => void }> = ({ side, onPlay }) => {
  const away = useSectionDwarfUp();
  const [greet] = useState(() => !alreadyGreeted());
  useEffect(() => {
    if (away) return;
    try {
      window.sessionStorage.setItem(GREETED_KEY, "1");
    } catch {
      // Storage unavailable: he greets again on the next page, which is harmless.
    }
  }, [away]);
  return <LuckyDwarfPeekView side={side} greet={greet && !away} away={away} onPlay={onPlay} />;
};

/**
 * Invites students and guests to the lucky dwarf game from every page but the homepage, which has
 * the snow princess. Mounted in the public and student layouts. The side changes with the page, he
 * gives way to LuckyDwarfSectionPeek, and he leaves once the gift is opened.
 */
export const LuckyDwarfPeek: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const inviting = useDwarfInvite();
  if (!inviting) return null;
  return <Greeting key={pathname} side={peekSide(pathname)} onPlay={() => navigate(luckyDwarfPath())} />;
};