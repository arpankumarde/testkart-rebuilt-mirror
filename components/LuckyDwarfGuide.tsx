import React from "react";
import { ArrowRight } from "lucide-react";
import { DwarfArt } from "./DwarfArt";
import { WinterPrincessArt } from "./WinterPrincessArt";
import styles from "./LuckyDwarfGuide.module.css";

/**
 * The snow princess and a dwarf who walk into the homepage hero and invite the student to the
 * lucky dwarf game. Pass it as HomepageSearchHero's `guide`: from 1024px it stands on the snow in
 * the gap beside the search box, below that it is a row under it. The whole thing is one button.
 * `opened` is for a student who already has their gift. `waiting` keeps their place but holds the
 * walk until it is cleared.
 */
export const LuckyDwarfGuide: React.FC<{ onPlay: () => void; opened?: boolean; waiting?: boolean }> = ({
  onPlay,
  opened = false,
  waiting = false,
}) => (
  <div className={waiting ? `${styles.track} ${styles.waiting}` : styles.track}>
    <button type="button" className={styles.guide} onClick={onPlay}>
      <span className={styles.bubble}>
        <span className={styles.line}>{opened ? "Your gift is waiting!" : "I have a gift for you!"}</span>{" "}
        <span className={styles.cta}>
          {opened ? "See your gift" : "Pick your dwarf"}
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
