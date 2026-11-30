import { WINTER_THEME_ENABLED } from "../helpers/winterTheme";
import styles from "./WinterHeaderScene.module.css";

const c = (...keys: string[]) => keys.map((k) => styles[k] ?? "").join(" ");

/* Add to the page header's className so the scene is placed against it. */
export const winterHeaderHost = WINTER_THEME_ENABLED ? styles.host : "";

function Reindeer({ x, y, lead = false }: { x: number; y: number; lead?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path className={c("leg")} d="M22 38 12 45 8 43M26 39 18 48M47 37 59 43M51 35 63 38" />
      <ellipse className={c("f", "fur")} cx={36} cy={32} rx={20} ry={10} />
      <ellipse className={styles.belly} cx={37} cy={36.4} rx={12} ry={3.4} />
      <ellipse className={c("f", "snow")} cx={56.5} cy={27.5} rx={3.4} ry={2.4} />
      <path className={c("f", "fur")} d="M19 28 11 16 18 12.5 27 25Z" />
      <path className={styles.antler} d="M12 10C11 5 8 3 4 2M10 6 6 7.5M15 9.5C17 4.5 20 2.5 24 1.5M18 5 21.5 7" />
      <ellipse className={c("f", "fur")} cx={17} cy={10} rx={3.2} ry={1.6} transform="rotate(-30 17 10)" />
      <ellipse className={c("f", "fur")} cx={10} cy={14} rx={7.5} ry={5} transform="rotate(-12 10 14)" />
      <circle className={styles.eye} cx={9.5} cy={12} r={1.1} />
      <circle className={lead ? styles.noseRed : styles.nose} cx={3} cy={15.6} r={lead ? 2.6 : 2} />
      <path className={styles.collar} d="M18.5 25.5Q22.5 29 27 25" />
      <circle className={c("f", "gold")} cx={22.6} cy={28.6} r={1.8} />
    </g>
  );
}

/* Santa in his sleigh with a gift sack, pulled by two reindeer, flying left. */
function Sleigh({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 8 320 84" focusable="false">
      <path className={styles.trail} d="M252 70C270 76 290 72 314 58" />
      <path className={c("f", "gold", "sparkle")} d="M282 62l1.4 3 3 1.4-3 1.4-1.4 3-1.4-3-3-1.4 3-1.4z" />
      <path className={c("f", "gold", "sparkle", "sparkleLate")} d="M306 72l1.1 2.4 2.4 1.1-2.4 1.1-1.1 2.4-1.1-2.4-2.4-1.1 2.4-1.1z" />
      <g className={styles.bob}>
        <Reindeer x={0} y={14} lead />
        <Reindeer x={70} y={24} />
        <g transform="translate(150 28)">
          <rect className={c("f", "giftA")} x={87} y={6} width={9} height={8} rx={1} />
          <rect className={c("f", "giftB")} x={96} y={2} width={8} height={10} rx={1} />
          <path className={c("f", "sack")} d="M84 32C80 18 86 9 96 10C106 11 110 21 104 34Z" />
          <path className={c("f", "red")} d="M52 40C50 22 56 15 64 15C72 15 77 23 75 40Z" />
          <path className={styles.arm} d="M57 25C51 26 46 27 42 27" />
          <circle className={c("f", "mitten")} cx={40.5} cy={27} r={2.7} />
          <circle className={c("f", "skin")} cx={63} cy={10.5} r={5.6} />
          <path className={c("f", "snow")} d="M57 11C56 18 60 22.5 63 22.5C66 22.5 70 18 69 11C67 14 59 14 57 11Z" />
          <path className={c("f", "red")} d="M57 7.5C59 2 64-1 69 0C73 1 77 3 80 6.5L69 7.5Z" />
          <rect className={c("f", "snow")} x={56} y={5.8} width={14} height={3.6} rx={1.8} />
          <circle className={c("f", "snow")} cx={80.5} cy={6.8} r={2.5} />
          <circle className={styles.eye} cx={60.4} cy={9.8} r={0.9} />
          <path className={c("f", "sleighBody")} d="M16 47C8 46 4 38 7 32C9 28 15 28 16 33C17 36 20 37 24 37H78C80 28 86 20 96 19C101 19 101 25 98 30L92 47Z" />
          <path className={styles.trim} d="M24 37H78M38 42.5C44 39.5 50 45.5 56 42.5S66 39.5 72 42.5" />
          <path className={styles.runner} d="M10 54H90C96 54 98 50 96 47M10 54C4 54 2 49 6 47M22 47V54M50 47V54M80 47V54" />
        </g>
        <path className={styles.rein} d="M190 55Q140 58 93 52.6M93 52.6Q58 50 23 42.6" />
      </g>
    </svg>
  );
}

/* A small decorated tree and a pile of wrapped gifts on a snow mound. */
function GiftCorner({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 200 100" focusable="false">
      <rect className={c("f", "trunk")} x={36} y={80} width={8} height={10} />
      <path className={c("f", "pine")} d="M40 10 62 40H52L68 62H56L72 84H8L24 62H12L28 40H18Z" />
      <circle className={c("f", "red", "bauble")} cx={32} cy={50} r={3.4} />
      <circle className={c("f", "gold", "bauble", "baubleLate")} cx={50} cy={56} r={3.4} />
      <circle className={c("f", "blue", "bauble")} cx={27} cy={74} r={3.4} />
      <circle className={c("f", "red", "bauble", "baubleLate")} cx={55} cy={76} r={3.4} />
      <circle className={c("f", "blue", "bauble")} cx={42} cy={33} r={3} />
      <path className={c("f", "gold", "star")} d="M40 0l2.6 5.4 5.9.8-4.3 4.1 1 5.8L40 13.4l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z" />

      <rect className={c("f", "butter")} x={90} y={26} width={26} height={20} rx={2} />
      <rect className={c("f", "butterLid")} x={88} y={22} width={30} height={6} rx={1.5} />
      <rect className={c("ribbonRed")} x={100.5} y={22} width={5} height={24} />
      <rect className={c("f", "coral")} x={80} y={52} width={44} height={38} rx={2.5} />
      <rect className={c("f", "coralLid")} x={77} y={46} width={50} height={9} rx={2} />
      <rect className={styles.ribbonCream} x={99} y={46} width={6} height={44} />
      <path className={c("f", "cream")} d="M102 46C90 34 86 44 102 46C118 44 114 34 102 46Z" />
      <rect className={c("f", "sage")} x={128} y={64} width={34} height={26} rx={2} />
      <rect className={c("f", "sageLid")} x={125} y={59} width={40} height={8} rx={1.8} />
      <rect className={styles.ribbonRed} x={142} y={59} width={6} height={31} />
      <path className={c("f", "red")} d="M145 59C135 49 131 58 145 59C159 58 155 49 145 59Z" />
      <rect className={c("f", "blue")} x={166} y={72} width={26} height={18} rx={2} />
      <rect className={c("f", "blueLid")} x={164} y={68} width={30} height={6} rx={1.5} />
      <rect className={styles.ribbonGold} x={176.5} y={68} width={5} height={22} />

      <path className={c("f", "snow", "mound")} d="M0 97C18 86 48 83 80 87C112 82 160 81 200 95V100H0Z" />
    </svg>
  );
}

/* Sparkle trail rising from the tree's star to the sleigh (split layout). */
function TakeOffTrail() {
  return (
    <svg className={styles.takeOff} viewBox="0 0 160 160" focusable="false">
      <path className={styles.trail} d="M34 150C18 108 52 44 136 18" />
      <path className={c("f", "gold", "sparkle")} d="M30 112l1.3 2.8 2.8 1.3-2.8 1.3-1.3 2.8-1.3-2.8-2.8-1.3 2.8-1.3z" />
      <path className={c("f", "gold", "sparkle", "sparkleLate")} d="M62 54l1.6 3.4 3.4 1.6-3.4 1.6-1.6 3.4-1.6-3.4-3.4-1.6 3.4-1.6z" />
      <path className={c("f", "gold", "sparkle")} d="M104 22l1.1 2.4 2.4 1.1-2.4 1.1-1.1 2.4-1.1-2.4-2.4-1.1 2.4-1.1z" />
    </svg>
  );
}

/**
 * Christmas scene for a listing page header: Santa's sleigh with reindeer and a
 * tree with gifts, placed in the header's empty space. "centered" suits a
 * centred title with tabs (courses, mock tests), "compact" a short centred
 * header (study notes), "search" a centred title over a lone search box
 * (bundles), "split" a left text column with art on the right (tutors).
 * Shown from 1200px wide only; hidden when the theme is off.
 */
export function WinterHeaderScene({ layout }: { layout: "centered" | "compact" | "search" | "split" }) {
  if (!WINTER_THEME_ENABLED) return null;
  return (
    <div className={`${styles.layer} ${styles[layout]}`} aria-hidden="true">
      <GiftCorner className={styles.gifts} />
      {layout === "split" && <TakeOffTrail />}
      <Sleigh className={styles.sleigh} />
    </div>
  );
}
