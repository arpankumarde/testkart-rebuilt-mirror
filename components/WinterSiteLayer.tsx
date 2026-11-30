import type { CSSProperties } from "react";
import { SnowCap } from "./WinterSection";
import { WinterFooterScene } from "./WinterFooterScene";
import styles from "./WinterSiteLayer.module.css";

const r = (n: number) => Math.round(n * 10) / 10;
const delay = (s: number): CSSProperties => ({ animationDelay: `${s.toFixed(2)}s` });

/* One swag of pine garland: a needled rope dipping between two red bows,
   with four glowing bulbs hanging from it. */
const SWAG_W = 140;
const SWAG_COUNT = 20;
const ROPE = `M0 4Q${SWAG_W / 2} 22 ${SWAG_W} 4`;
const TONES = ["bulbRed", "bulbGold", "bulbBlue", "bulbGreen"] as const;
const BULBS = [0.2, 0.4, 0.6, 0.8].map((t, i) => ({
  x: r(SWAG_W * t),
  y: r(4 * (1 - t) ** 2 + 2 * (1 - t) * t * 22 + 4 * t * t),
  tilt: i % 2 === 0 ? -10 : 10,
}));

function Swag({ index }: { index: number }) {
  return (
    <svg className={styles.swag} viewBox={`0 0 ${SWAG_W} 30`} focusable="false">
      <path className={styles.rope} d={ROPE} />
      <path className={styles.ropeNeedles} d={ROPE} />
      <path className={styles.ropeTips} d={ROPE} />
      {BULBS.map((b, i) => (
        <g
          key={i}
          className={`${styles.bulb} ${styles[TONES[(i + index) % TONES.length]]}`}
          style={delay(((index * 4 + i) * 0.47) % 2.6)}
          transform={`rotate(${b.tilt} ${b.x} ${b.y})`}
        >
          <rect className={styles.bulbCap} x={b.x - 2} y={b.y} width={4} height={3.6} rx={0.9} />
          <ellipse className={styles.bulbGlass} cx={b.x} cy={b.y + 7.4} rx={3.4} ry={4.8} />
          <ellipse className={styles.bulbSpark} cx={b.x - 1.1} cy={b.y + 6} rx={1} ry={1.7} />
        </g>
      ))}
      <g className={styles.bow}>
        <path d="M0 4C-7 -3 -10 5 -6 7C-4 8 -2 6 0 4ZM0 4C7 -3 10 5 6 7C4 8 2 6 0 4Z" />
        <path d="M0 4L-4 14L-1.5 13L0 4L1.5 13L4 14Z" />
        <circle cx={0} cy={4} r={2} />
      </g>
    </svg>
  );
}

/* Ornaments hanging into the empty side margins on wide screens. */
function HangingOrnaments({ side }: { side: "left" | "right" }) {
  return (
    <svg className={`${styles.ornaments} ${styles[side]}`} viewBox="0 0 60 150" focusable="false">
      <g className={styles.swing} style={delay(side === "left" ? 0 : 0.9)}>
        <path className={styles.string} d="M16 0V88" />
        <rect className={`${styles.gold} ${styles.inked}`} x={12.5} y={86} width={7} height={5} rx={1.2} />
        <circle className={`${styles.red} ${styles.inked}`} cx={16} cy={104} r={14} />
        <path className={styles.band} d="M2.6 101c4.4 2.8 8.9 2.8 13.4 0s9-2.8 13.4 0" />
        <circle className={styles.shine} cx={11} cy={98.5} r={2.6} />
      </g>
      <g className={styles.swing} style={delay(side === "left" ? 1.4 : 0.4)}>
        <path className={styles.string} d="M44 0V44" />
        <path
          className={`${styles.gold} ${styles.inked}`}
          d="M44 44L47.2 52.6L56.3 53L49.2 58.7L51.6 67.5L44 62.5L36.4 67.5L38.8 58.7L31.7 53L40.8 52.6Z"
        />
      </g>
      <g className={styles.swing} style={delay(side === "left" ? 0.7 : 1.6)}>
        <path className={styles.string} d="M30 0V120" />
        <rect className={`${styles.gold} ${styles.inked}`} x={27} y={118} width={6} height={4} rx={1} />
        <circle className={`${styles.blue} ${styles.inked}`} cx={30} cy={131} r={10} />
        <circle className={styles.shine} cx={26.5} cy={127.5} r={2} />
      </g>
    </svg>
  );
}

/**
 * Site-wide winter decoration for public pages (SharedLayout decides where):
 * a pine garland band with glowing bulbs and bows under the navbar, which
 * takes its own 30px of space so it never covers page titles or breadcrumbs,
 * plus hanging ornaments in the side margins from 1600px. Decorative only.
 */
export function WinterGarland() {
  return (
    <div className={styles.garland} aria-hidden>
      <div className={styles.strip}>
        {Array.from({ length: SWAG_COUNT }, (_, i) => (
          <Swag key={i} index={i} />
        ))}
      </div>
      <HangingOrnaments side="left" />
      <HangingOrnaments side="right" />
    </div>
  );
}

/** Snow resting along the footer's top edge, with a Christmas scene standing on it. Place right before the footer. */
export function WinterFooterSnow() {
  return (
    <>
      <WinterFooterScene />
      <div className={styles.footerSnow} aria-hidden>
        <SnowCap full />
      </div>
    </>
  );
}
