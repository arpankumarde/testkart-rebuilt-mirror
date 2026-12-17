import React from "react";
import { ArrowRight } from "lucide-react";
import { DwarfArt } from "./DwarfArt";
import { WinterPrincessArt } from "./WinterPrincessArt";
import { INVITE_GREETING, type DwarfGreeting } from "../helpers/luckyDwarfs";
import styles from "./LuckyDwarfGuide.module.css";

/**
 * The snow princess and a dwarf who walk into the homepage hero and lead the student to the lucky
 * dwarf game, or back to the gift they opened there. Pass it as HomepageSearchHero's `guide`: from
 * 1024px it stands on the snow in the gap beside the search box, below that it is a row under it.
 * The whole thing is one button. `waiting` keeps their place but holds the walk until it is cleared.
 */
export const LuckyDwarfGuide: React.FC<{ onPlay: () => void; waiting?: boolean; greeting?: DwarfGreeting }> = ({
  onPlay,
  waiting = false,
  greeting = INVITE_GREETING,
}) => (
  <div className={waiting ? `${styles.track} ${styles.waiting}` : styles.track}>
    <button type="button" className={styles.guide} onClick={onPlay}>
      <span className={styles.bubble}>
        <span className={styles.line}>{greeting.line}</span>{" "}
        <span className={styles.cta}>
          {greeting.cta}
          <ArrowRight size={14} aria-hidden="true" />
        </span>
      </span>
      <span className={styles.pair}>
        <span className={styles.princess}>
          <WinterPrincessArt />
        </span>
        <span className={styles.dwarf}>
          <DwarfArt id="notely" />
        </span>
      </span>
    </button>
  </div>
);
