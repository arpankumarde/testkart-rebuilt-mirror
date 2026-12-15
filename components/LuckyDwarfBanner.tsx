import React from "react";
import { ArrowRight } from "lucide-react";
import { DwarfArt } from "./DwarfArt";
import { GoldenKey } from "./DwarfGiftArt";
import styles from "./LuckyDwarfBanner.module.css";

/** Homepage invitation to the lucky dwarf game: three of the cast peeking over a snow drift. */
export const LuckyDwarfBanner: React.FC<{ onPlay?: () => void; endsLabel: string }> = ({ onPlay, endsLabel }) => (
  <section className={styles.banner} aria-label="Winter gift game">
    <div className={styles.copy}>
      <p className={styles.key}>
        <GoldenKey className={styles.keyIcon} />
        You have 1 golden key
      </p>
      <h2>Seven dwarfs. One gift is yours.</h2>
      <p className={styles.text}>Pick a dwarf, unlock the gift and save on your next course, test series or notes.</p>
      <div className={styles.foot}>
        <button type="button" className={styles.cta} onClick={onPlay}>
          Pick my dwarf
          <ArrowRight size={18} aria-hidden="true" />
        </button>
        <span>{endsLabel}</span>
      </div>
    </div>
    <div className={styles.cast} aria-hidden="true">
      <span><DwarfArt id="dawn" withGift={false} /></span>
      <span><DwarfArt id="chai" mood="chosen" withGift={false} /></span>
      <span><DwarfArt id="quill" withGift={false} /></span>
    </div>
    <svg className={styles.drift} viewBox="0 0 1200 90" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d="M0 74C180 58 330 82 520 70C680 60 760 22 900 20C1030 18 1110 40 1200 30V90H0Z" fill="#EEF5F6" />
    </svg>
  </section>
);
