import { WINTER_THEME_ENABLED } from "../helpers/winterTheme";
import { SnowCap } from "./WinterSection";
import styles from "./WinterCart.module.css";

const c = (...keys: string[]) => keys.map((k) => styles[k] ?? "").join(" ");

/* Cart page hooks: add to the card (position: relative) and to the cart heading. */
export const winterCartHost = WINTER_THEME_ENABLED ? styles.host : "";
export const winterCartSummaryHost = WINTER_THEME_ENABLED ? `${styles.host} ${styles.summaryHost}` : "";
export const winterCartHeading = WINTER_THEME_ENABLED ? styles.hangHeading : "";

/* Snow along the top edge of a cart card. The card needs winterCartHost. */
export function WinterCartCap() {
  if (!WINTER_THEME_ENABLED) return null;
  return <SnowCap className={styles.capRadius} />;
}

/* Empty-cart art: a shopping cart heaped with snow and gifts, and a snowman beside it. */
export function WinterEmptyCartArt() {
  return (
    <svg className={styles.art} viewBox="0 0 184 122" aria-hidden="true" focusable="false">
      <path className={c("f", "gold", "twinkle")} d="M24 10l1.6 3.4 3.4 1.6-3.4 1.6-1.6 3.4-1.6-3.4-3.4-1.6 3.4-1.6z" />
      <path className={c("f", "gold", "twinkle", "twinkleLate")} d="M150 6l1.2 2.6 2.6 1.2-2.6 1.2-1.2 2.6-1.2-2.6-2.6-1.2 2.6-1.2z" />
      <circle className={c("f", "flake")} cx={8} cy={34} r={2} />
      <circle className={c("f", "flake")} cx={176} cy={30} r={2.2} />
      <circle className={c("f", "flake")} cx={136} cy={20} r={1.6} />

      <path className={c("f", "snow", "edge")} d="M0 114C28 105 66 104 98 108C130 103 162 104 184 113V122H0Z" />

      <g className={styles.ink}>
        <rect className={c("f", "coral")} x={44} y={22} width={26} height={26} rx={2} />
        <rect className={c("f", "coralLid")} x={42} y={18} width={30} height={7} rx={1.6} />
        <rect className={c("f", "cream")} x={54} y={18} width={6} height={30} />
        <path className={c("f", "cream")} d="M57 18C47 8 43 17 57 18C71 17 67 8 57 18Z" />
        <rect className={c("f", "sage")} x={75} y={30} width={22} height={18} rx={2} />
        <rect className={c("f", "sageLid")} x={73} y={26} width={26} height={6} rx={1.4} />
        <rect className={c("f", "red")} x={83.5} y={26} width={5} height={22} />
        <rect className={c("f", "butter")} x={102} y={16} width={24} height={32} rx={2} />
        <rect className={c("f", "butterLid")} x={100} y={12} width={28} height={7} rx={1.6} />
        <rect className={c("f", "blue")} x={111} y={12} width={6} height={36} />
        <path className={c("f", "red")} d="M114 12C104 2 100 11 114 12C128 11 124 2 114 12Z" />
      </g>

      <path className={styles.frame} d="M12 30H27L42 86H124" />
      <path className={c("f", "basket")} d="M33 44H140L129 76H42Z" />
      <path className={styles.grid} d="M61 44V76M87 44V76M113 44V76M37 60H135" />
      <path className={styles.frameThin} d="M33 44H140L129 76H42Z" />
      <path
        className={c("f", "snow", "edge")}
        d="M31 45C30 39 38 39 45 41C53 38 62 41 71 40C81 38 91 42 101 40C111 38 123 41 132 40C139 39 143 41 142 46C140 50 136 48 133 48C127 48 125 53 121 51C117 49 111 49 100 49C88 49 84 54 80 51C76 48 61 49 51 49C45 49 43 53 39 50C35 49 31 48 31 45Z"
      />
      <ellipse className={c("f", "snow", "edge")} cx={19} cy={28.5} rx={8.5} ry={3.6} />
      <circle className={c("f", "wheel")} cx={52} cy={97} r={7.5} />
      <circle className={c("f", "wheel")} cx={116} cy={97} r={7.5} />
      <circle className={c("f", "hub")} cx={52} cy={97} r={2.6} />
      <circle className={c("f", "hub")} cx={116} cy={97} r={2.6} />

      <g className={styles.snowman}>
        <circle className={c("f", "snow", "edge")} cx={160} cy={97} r={13} />
        <circle className={c("f", "snow", "edge")} cx={160} cy={75} r={9.5} />
        <rect className={c("f", "hat")} x={153.5} y={54} width={13} height={11} rx={1.2} />
        <rect className={c("f", "hat")} x={149.5} y={63.5} width={21} height={3.4} rx={1.7} />
        <rect className={c("f", "red")} x={153.5} y={60} width={13} height={2.6} />
        <circle className={c("f", "eye")} cx={156.8} cy={73} r={1.2} />
        <circle className={c("f", "eye")} cx={163.2} cy={73} r={1.2} />
        <path className={c("f", "carrot")} d="M160 75.6L168.5 77.6L160 79Z" />
        <path className={c("f", "red", "inkThin")} d="M150.8 82.6Q160 88 169.2 82.6V86.2Q160 91.6 150.8 86.2Z" />
        <rect className={c("f", "red", "inkThin")} x={163} y={85} width={4.6} height={10} rx={1.2} />
        <circle className={c("f", "eye")} cx={160} cy={93} r={1.4} />
        <circle className={c("f", "eye")} cx={160} cy={100} r={1.4} />
        <path className={styles.twig} d="M150.5 92L140 86M143.5 88L141 84.5M169.5 92L178 85" />
      </g>
    </svg>
  );
}
