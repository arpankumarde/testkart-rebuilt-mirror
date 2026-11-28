import { useMemo, type CSSProperties } from "react";
import styles from "./WinterSnowfall.module.css";

type WinterSnowfallProps = {
  count: number;
  /** Flakes shown below 768px; the rest are desktop only. */
  mobileCount: number;
  seed: number;
  /** Seconds for one flake to cross the box, slowest and fastest. */
  minDuration: number;
  maxDuration: number;
  className?: string;
};

// Seeded so server and client render the same flakes.
function seededRandom(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const fixed = (n: number) => n.toFixed(2);

/**
 * Falling snow for a positioned box. Each flake is a full-height column whose
 * translateY(%) is relative to the box, so the fall speed adapts to any box
 * height with transforms only. The golden-ratio x spacing keeps any prefix of
 * flakes (the phone subset) spread across the width. Under reduced motion the
 * flakes rest at fixed random heights.
 */
export function WinterSnowfall({ count, mobileCount, seed, minDuration, maxDuration, className }: WinterSnowfallProps) {
  const flakes = useMemo(() => {
    const rnd = seededRandom(seed);
    return Array.from({ length: count }, (_, i) => {
      const star = i % 4 === 3;
      const duration = minDuration + rnd() * (maxDuration - minDuration);
      const style = {
        "--x": `${fixed(((i * 0.618034 + rnd() * 0.06) % 1) * 100)}%`,
        "--y": `${fixed(rnd() * 90)}%`,
        "--s": `${fixed(star ? 10 + rnd() * 5 : 3.5 + rnd() * 4)}px`,
        "--d": `${fixed(duration)}s`,
        "--delay": `${fixed(-rnd() * duration)}s`,
        "--sw": `${fixed(6 + rnd() * 14)}px`,
        "--sd": `${fixed(2.4 + rnd() * 2.6)}s`,
      } as CSSProperties;
      return { star, style, desktopOnly: i >= mobileCount };
    });
  }, [count, mobileCount, seed, minDuration, maxDuration]);

  return (
    <div className={`${styles.snow} ${className ?? ""}`} aria-hidden>
      {flakes.map((flake, i) => (
        <span key={i} className={`${styles.flake} ${flake.desktopOnly ? styles.desktopOnly : ""}`} style={flake.style}>
          {flake.star ? (
            <svg className={styles.star} viewBox="-10 -10 20 20" focusable="false">
              <path d="M0-9V9M-7.8-4.5 7.8 4.5M-7.8 4.5 7.8-4.5M-2.6-7.4 0-5 2.6-7.4M-2.6 7.4 0 5 2.6 7.4" />
            </svg>
          ) : (
            <span className={styles.dot} />
          )}
        </span>
      ))}
    </div>
  );
}

/**
 * Light snowfall behind the homepage sections. The layer covers the whole
 * page container (which must be position: relative; isolation: isolate) and
 * holds a viewport-tall sticky box, so the snow stays on screen while
 * scrolling and ends with the page. The negative z-index is inline because
 * Floot strips negative z-index from module CSS.
 */
export function WinterPageSnow() {
  return (
    <div className={styles.page} style={{ zIndex: -1 }} aria-hidden>
      <div className={styles.pageViewport}>
        <WinterSnowfall count={28} mobileCount={12} seed={20261225} minDuration={16} maxDuration={30} />
      </div>
    </div>
  );
}
