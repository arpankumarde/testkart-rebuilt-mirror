import type { CSSProperties } from "react";
import { WinterSnowfall } from "./WinterSnowfall";
import styles from "./WinterHeroOverlay.module.css";

const r = (n: number) => Math.round(n * 10) / 10;
const delay = (s: number): CSSProperties => ({ animationDelay: `${s.toFixed(2)}s` });

/* Fairy lights: one swag of wire with five bulbs, repeated across the top. */
const SWAG_WIDTH = 160;
const SWAG_COUNT = 16;
const BULB_TONES = ["bulbRed", "bulbGold", "bulbGreen", "bulbBlue", "bulbCoral"] as const;
const BULBS = [0.1, 0.3, 0.5, 0.7, 0.9].map((t, i) => {
  const y = 3 * (1 - t) ** 2 + 2 * (1 - t) * t * 26 + 3 * t * t;
  return { x: r(SWAG_WIDTH * t), y: r(y), tilt: i % 2 === 0 ? -12 : 12 };
});

function FairyLights() {
  return (
    <div className={styles.lights}>
      {Array.from({ length: SWAG_COUNT }, (_, s) => (
        <svg key={s} className={styles.swag} viewBox={`0 0 ${SWAG_WIDTH} 34`} focusable="false">
          <path className={styles.wire} d={`M0 3Q${SWAG_WIDTH / 2} 26 ${SWAG_WIDTH} 3`} />
          {BULBS.map((b, i) => (
            <g
              key={i}
              className={`${styles.bulb} ${styles[BULB_TONES[i]]}`}
              style={delay(((s * 5 + i) * 0.53) % 2.6)}
              transform={`rotate(${b.tilt} ${b.x} ${b.y})`}
            >
              <rect className={styles.bulbCap} x={b.x - 2.2} y={b.y - 1} width={4.4} height={4.4} rx={1} />
              <ellipse className={styles.bulbGlass} cx={b.x} cy={b.y + 8.6} rx={3.8} ry={5.4} />
              <ellipse className={styles.bulbSpark} cx={b.x - 1.2} cy={b.y + 7} rx={1.1} ry={1.9} />
            </g>
          ))}
        </svg>
      ))}
    </div>
  );
}

/* Pines are three stacked triangles (bottom tier first), each with a shaded
   right half, an ink outline and a lens of snow along its base. */
type Tier = { ya: number; yb: number; a: number };

function pineTiers(b: number, h: number): Tier[] {
  return [
    { ya: b - h * 0.52, yb: b - h * 0.05, a: h * 0.36 },
    { ya: b - h * 0.78, yb: b - h * 0.28, a: h * 0.28 },
    { ya: b - h, yb: b - h * 0.55, a: h * 0.2 },
  ];
}

const triangle = (x: number, t: Tier) => `M${r(x)} ${r(t.ya)}L${r(x + t.a)} ${r(t.yb)}L${r(x - t.a)} ${r(t.yb)}Z`;

function drapePath(x: number, y: number, a: number, d: number) {
  return (
    `M${r(x - a)} ${r(y)}Q${r(x - a / 2)} ${r(y + d)} ${r(x)} ${r(y + d * 0.3)}` +
    `Q${r(x + a / 2)} ${r(y + d)} ${r(x + a)} ${r(y)}` +
    `Q${r(x + a * 0.55)} ${r(y - d * 1.3)} ${r(x)} ${r(y - d)}` +
    `Q${r(x - a * 0.55)} ${r(y - d * 1.3)} ${r(x - a)} ${r(y)}Z`
  );
}

function capPath(x: number, t: Tier) {
  const cy = t.ya + (t.yb - t.ya) * 0.3;
  const cw = t.a * 0.3;
  return `M${r(x)} ${r(t.ya)}L${r(x + cw)} ${r(cy)}Q${r(x + cw * 0.4)} ${r(cy - 2)} ${r(x)} ${r(cy + 1.5)}Q${r(x - cw * 0.4)} ${r(cy - 2)} ${r(x - cw)} ${r(cy)}Z`;
}

function Pine({ x, b, h, tree = false }: { x: number; b: number; h: number; tree?: boolean }) {
  const tiers = pineTiers(b, h);
  const d = h * 0.035;
  return (
    <g className={tree ? styles.tree : styles.pine}>
      <rect className={styles.trunk} x={r(x - h * 0.045)} y={r(b - h * 0.08)} width={r(h * 0.09)} height={r(h * 0.1)} rx={1.5} />
      {tiers.map((t, i) => (
        <g key={i}>
          <path className={styles.tierFill} d={triangle(x, t)} />
          <path className={styles.tierShade} d={`M${r(x)} ${r(t.ya)}L${r(x + t.a)} ${r(t.yb)}L${r(x)} ${r(t.yb)}Z`} />
          <path className={styles.outline} d={triangle(x, t)} />
          <path className={styles.snow} d={drapePath(x, t.yb, t.a, d)} />
        </g>
      ))}
      <path className={styles.snow} d={capPath(x, tiers[2])} />
    </g>
  );
}

function FarPine({ x, b, h }: { x: number; b: number; h: number }) {
  const tiers = pineTiers(b, h);
  return (
    <g className={styles.farPine}>
      {tiers.map((t, i) => (
        <path key={i} d={triangle(x, t)} />
      ))}
      <path className={styles.farCap} d={capPath(x, tiers[2])} />
    </g>
  );
}

function starPath(cx: number, cy: number, outer: number, inner: number) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? outer : inner;
    return `${r(cx + rad * Math.cos(angle))} ${r(cy + rad * Math.sin(angle))}`;
  });
  return `M${pts.join("L")}Z`;
}

function sparklePath(x: number, y: number, s: number) {
  const k = s * 0.26;
  return `M${x} ${y - s}L${r(x + k)} ${r(y - k)}L${x + s} ${y}L${r(x + k)} ${r(y + k)}L${x} ${y + s}L${r(x - k)} ${r(y + k)}L${x - s} ${y}L${r(x - k)} ${r(y - k)}Z`;
}

type Tone = "red" | "gold" | "blue" | "cream";
const BAUBLE_CLASS: Record<Tone, string> = {
  red: styles.fillRed,
  gold: styles.fillGold,
  blue: styles.fillBlue,
  cream: styles.fillCream,
};

const BAUBLES: [number, number, Tone][] = [
  [322, 128, "red"],
  [346, 108, "blue"],
  [304, 176, "gold"],
  [356, 166, "red"],
  [328, 192, "cream"],
  [366, 194, "blue"],
  [294, 234, "red"],
  [336, 224, "gold"],
  [372, 246, "cream"],
  [270, 248, "blue"],
  [352, 246, "red"],
];

const TREE_LIGHTS: [number, number][] = [
  [330, 72], [316, 92], [344, 96], [308, 138], [352, 140], [300, 160], [338, 150],
  [370, 186], [318, 186], [286, 222], [322, 238], [360, 232], [392, 248], [276, 254],
];

function Gift({ x, y, w, h, box, lid, ribbon }: { x: number; y: number; w: number; h: number; box: string; lid: string; ribbon: string }) {
  const lidH = Math.max(6, h * 0.28);
  const rw = Math.max(4, w * 0.15);
  const cx = x + w / 2;
  return (
    <g>
      <rect className={`${box} ${styles.inked}`} x={x} y={y + lidH / 2} width={w} height={h - lidH / 2} rx={2.5} />
      <rect className={ribbon} x={cx - rw / 2} y={y} width={rw} height={h - 0.8} />
      <rect className={`${lid} ${styles.inked}`} x={x - 3} y={y} width={w + 6} height={lidH} rx={2} />
      <rect className={ribbon} x={cx - rw / 2} y={y + 0.7} width={rw} height={lidH - 1.4} />
      <path
        className={`${ribbon} ${styles.inked}`}
        d={`M${cx} ${y}C${cx - 13} ${y - 11} ${cx - 15} ${y + 2} ${cx} ${y}C${cx + 15} ${y + 2} ${cx + 13} ${y - 11} ${cx} ${y}Z`}
      />
    </g>
  );
}

/* The decorated tree with its gifts and snow mound: the centrepiece of the
   desktop scene and, cropped, the whole tablet scene. */
function ChristmasTree() {
  return (
    <g>
      <Pine x={330} b={266} h={220} tree />
      <path className={styles.garland} d="M306 100Q334 124 362.9 120" />
      <path className={styles.garland} d="M294.4 158Q340 194 381.3 186" />
      <path className={styles.garland} d="M282.2 214Q344 250 397.7 240" />
      {BAUBLES.map(([x, y, tone], i) => (
        <g key={i}>
          <rect className={styles.fillGold} x={x - 2} y={y - 8.6} width={4} height={3.2} rx={0.8} />
          <circle className={`${BAUBLE_CLASS[tone]} ${styles.inked}`} cx={x} cy={y} r={6.2} />
          <circle className={styles.shine} cx={x - 2.1} cy={y - 2.1} r={1.6} />
        </g>
      ))}
      {TREE_LIGHTS.map(([x, y], i) => (
        <circle key={i} className={styles.treeLight} cx={x} cy={y} r={2.3} style={delay((i * 0.41) % 1.9)} />
      ))}
      <path className={`${styles.star} ${styles.inked}`} d={starPath(330, 40, 15, 6.5)} />
      <Gift x={262} y={238} w={40} h={32} box={styles.giftCoral} lid={styles.giftCoralLid} ribbon={styles.fillCream} />
      <Gift x={362} y={244} w={34} h={26} box={styles.giftSage} lid={styles.giftSageLid} ribbon={styles.fillRed} />
      <Gift x={300} y={250} w={24} h={20} box={styles.giftButter} lid={styles.giftButterLid} ribbon={styles.fillBlue} />
      <ellipse className={styles.ground} cx={330} cy={272} rx={86} ry={9} />
    </g>
  );
}

function Snowman() {
  return (
    <g>
      <ellipse className={styles.ground} cx={175} cy={271} rx={36} ry={6} />
      <path className={styles.twig} d="M157 204L132 186M140 191.5L135 182M193 204L218 190M210 194.5L214 184" />
      <circle className={`${styles.snowBody} ${styles.inked}`} cx={175} cy={244} r={27} />
      <circle className={`${styles.snowBody} ${styles.inked}`} cx={175} cy={205} r={20} />
      <circle className={`${styles.snowBody} ${styles.inked}`} cx={175} cy={173} r={15} />
      <circle className={styles.coal} cx={175} cy={202} r={2.2} />
      <circle className={styles.coal} cx={175} cy={214} r={2.2} />
      <circle className={styles.coal} cx={170} cy={170} r={1.8} />
      <circle className={styles.coal} cx={180} cy={170} r={1.8} />
      {[[168.5, 180.5], [172.5, 182.6], [177.5, 182.6], [181.5, 180.5]].map(([x, y], i) => (
        <circle key={i} className={styles.coal} cx={x} cy={y} r={1.1} />
      ))}
      <path className={`${styles.carrot} ${styles.inked}`} d="M175 174L191 177.5L175 179Z" />
      <g className={styles.scarfTail}>
        <path className={`${styles.fillRed} ${styles.inked}`} d="M181 190L189 212L182.5 214L176.5 193Z" />
        <path className={styles.scarfStripe} d="M181 200.5L186.5 198.5M183.5 207.5L188.5 205.5" />
      </g>
      <path className={`${styles.fillRed} ${styles.inked}`} d="M160.5 185Q175 193 189.5 185L190.5 191Q175 199 159.5 191Z" />
      <rect className={`${styles.hat} ${styles.inked}`} x={165} y={139} width={20} height={21} rx={2} />
      <rect className={styles.fillRed} x={165.7} y={151} width={18.6} height={4} />
      <rect className={`${styles.hat} ${styles.inked}`} x={160} y={158} width={30} height={4.5} rx={2.2} />
    </g>
  );
}

const SPARKLES: [number, number, number][] = [
  [420, 44, 7], [586, 118, 5], [240, 58, 5], [468, 96, 4.5], [150, 70, 6], [60, 120, 4], [372, 18, 4.5],
];

function WinterScene() {
  return (
    <svg className={styles.scene} viewBox="0 0 600 300" preserveAspectRatio="xMaxYMax meet" focusable="false">
      <circle className={`${styles.moon} ${styles.inked}`} cx={528} cy={58} r={24} />
      <circle className={styles.moonCrater} cx={519} cy={51} r={4.5} />
      <circle className={styles.moonCrater} cx={536} cy={66} r={3.2} />
      <circle className={styles.moonCrater} cx={533} cy={45} r={2} />
      {SPARKLES.map(([x, y, s], i) => (
        <path key={i} className={styles.sparkle} d={sparklePath(x, y, s)} style={delay(i * 0.45)} />
      ))}
      <path className={styles.hillFar} d="M20 300C60 250 120 226 200 224C290 222 340 200 430 204C510 208 560 240 590 300Z" />
      <FarPine x={180} b={229} h={36} />
      <FarPine x={205} b={226} h={28} />
      <FarPine x={410} b={207} h={40} />
      <FarPine x={438} b={206} h={30} />
      <FarPine x={520} b={215} h={34} />
      <path className={styles.hillMid} d="M0 300C50 268 130 256 230 258C330 260 400 246 480 250C540 253 580 276 600 300Z" />
      <Pine x={95} b={266} h={72} />
      <Pine x={470} b={254} h={112} />
      <Pine x={540} b={260} h={82} />
      <Snowman />
      <ChristmasTree />
      <path className={styles.ground} d="M40 300C120 282 220 274 330 274C440 274 520 282 580 300Z" />
    </svg>
  );
}

function WinterSceneCompact() {
  return (
    <svg className={styles.sceneCompact} viewBox="236 24 190 254" preserveAspectRatio="xMaxYMax meet" focusable="false">
      <ChristmasTree />
    </svg>
  );
}

/**
 * Winter / Christmas decoration for the homepage hero, rendered as the hero's
 * first child behind its content (the content column is z-index 1). Icy
 * backdrop, fairy lights along the top edge, falling snow and a snow drift
 * along the bottom edge at every width; the full scene (moon, hills, pines,
 * snowman, decorated tree and gifts) fills the empty right column from
 * 1024px, and the tree alone sits in the right corner on tablets. Decorative
 * only: aria-hidden, no pointer events, motion only without reduced motion.
 */
export function WinterHeroOverlay() {
  return (
    <div className={styles.layer} aria-hidden>
      <div className={styles.sceneFrame}>
        <WinterScene />
        <WinterSceneCompact />
      </div>
      <WinterSnowfall count={36} mobileCount={16} seed={1225} minDuration={8} maxDuration={15} />
      <FairyLights />
      <svg className={styles.drift} viewBox="0 0 1200 24" preserveAspectRatio="none" focusable="false">
        <path d="M0 24V14C60 6 120 10 180 12C260 15 300 4 380 8C460 12 520 16 600 10C680 4 760 6 840 12C920 18 980 8 1060 9C1120 10 1160 14 1200 12V24Z" />
      </svg>
    </div>
  );
}
