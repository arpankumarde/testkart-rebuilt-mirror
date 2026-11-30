import type { CSSProperties, ReactNode } from "react";
import { WINTER_THEME_ENABLED } from "../helpers/winterTheme";
import styles from "./WinterSection.module.css";

type Icon = "bauble" | "holly" | "snowflake" | "candyCane" | "gift" | "bell";

const ICON_SVGS: Record<Icon, { light: string; dark?: string }> = {
  bauble: {
    light:
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 31'><path d='M12 0v9' stroke='#b8862a' stroke-width='1.4' fill='none' stroke-linecap='round'/><rect x='9.5' y='8.2' width='5' height='3.2' rx='0.8' fill='#e9b23f' stroke='#2a3650' stroke-width='0.9'/><circle cx='12' cy='20.5' r='9' fill='#d9534a' stroke='#2a3650' stroke-width='1'/><path d='M3.4 19c2.8 1.8 5.7 1.8 8.6 0s5.8-1.8 8.6 0' fill='none' stroke='#e9b23f' stroke-width='1.7'/><circle cx='8.6' cy='16.6' r='1.8' fill='#fff4e0'/></svg>",
  },
  holly: {
    light:
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='1 2.5 22 19'><path d='M12 13C9 8 5 6 1.5 8.5c2 .6 2.6 1.8 2 3.4 1.6-.4 2.9.3 3.3 1.8 1.4-.9 3.2-.9 5.2-.7z' fill='#2f7a52' stroke='#1d4d34' stroke-width='0.8' stroke-linejoin='round'/><path d='M12 13c3-5 7-7 10.5-4.5-2 .6-2.6 1.8-2 3.4-1.6-.4-2.9.3-3.3 1.8-1.4-.9-3.2-.9-5.2-.7z' fill='#3a8f62' stroke='#1d4d34' stroke-width='0.8' stroke-linejoin='round'/><circle cx='10' cy='15' r='2.6' fill='#d9534a' stroke='#8e2a22' stroke-width='0.8'/><circle cx='14.2' cy='15.2' r='2.6' fill='#d9534a' stroke='#8e2a22' stroke-width='0.8'/><circle cx='12.1' cy='11.8' r='2.6' fill='#e0645a' stroke='#8e2a22' stroke-width='0.8'/><circle cx='11.3' cy='11' r='0.8' fill='#ffe9e4'/></svg>",
    dark:
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='1 2.5 22 19'><path d='M12 13C9 8 5 6 1.5 8.5c2 .6 2.6 1.8 2 3.4 1.6-.4 2.9.3 3.3 1.8 1.4-.9 3.2-.9 5.2-.7z' fill='#4fae7c' stroke='#2f7a52' stroke-width='0.8' stroke-linejoin='round'/><path d='M12 13c3-5 7-7 10.5-4.5-2 .6-2.6 1.8-2 3.4-1.6-.4-2.9.3-3.3 1.8-1.4-.9-3.2-.9-5.2-.7z' fill='#62c08f' stroke='#2f7a52' stroke-width='0.8' stroke-linejoin='round'/><circle cx='10' cy='15' r='2.6' fill='#ef6b60'/><circle cx='14.2' cy='15.2' r='2.6' fill='#ef6b60'/><circle cx='12.1' cy='11.8' r='2.6' fill='#f47d72'/><circle cx='11.3' cy='11' r='0.8' fill='#ffe9e4'/></svg>",
  },
  // Featured courses' panel is dark green in light mode and light mint in dark mode, so the flake inverts.
  snowflake: {
    light:
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='#dcecf9' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><path d='M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9.5 3.8 12 6l2.5-2.2M9.5 20.2 12 18l2.5 2.2M3.6 10.5l3.2-.9-.8-3.2M20.4 13.5l-3.2.9.8 3.2M3.6 13.5l3.2.9-.8 3.2M20.4 10.5l-3.2-.9.8-3.2'/></svg>",
    dark:
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='#2b5e80' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><path d='M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9.5 3.8 12 6l2.5-2.2M9.5 20.2 12 18l2.5 2.2M3.6 10.5l3.2-.9-.8-3.2M20.4 13.5l-3.2.9.8 3.2M3.6 13.5l3.2.9-.8 3.2M20.4 10.5l-3.2-.9.8-3.2'/></svg>",
  },
  candyCane: {
    light:
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'><path d='M14.5 21V8.5a3.5 3.5 0 0 0-7 0v1' stroke='#2a3650' stroke-width='5.4' stroke-linecap='round'/><path d='M14.5 21V8.5a3.5 3.5 0 0 0-7 0v1' stroke='#fffaf3' stroke-width='3.6' stroke-linecap='round'/><path d='M14.5 21V8.5a3.5 3.5 0 0 0-7 0v1' stroke='#d9534a' stroke-width='3.6' stroke-dasharray='2.2 2.4'/></svg>",
  },
  gift: {
    light:
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' stroke='#2a3650' stroke-width='0.9' stroke-linejoin='round'><rect x='4' y='10.5' width='16' height='11' rx='1.4' fill='#f08c6c'/><rect x='2.8' y='7.5' width='18.4' height='4' rx='1' fill='#d97355'/><rect x='10.6' y='7.9' width='2.8' height='13.2' fill='#fbf1dd' stroke='none'/><path d='M12 7.5C9 3.5 5.5 5 7.5 7.5zM12 7.5c3-4 6.5-2.5 4.5 0z' fill='#fbf1dd'/></svg>",
  },
  bell: {
    light:
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 31' stroke='#6b4a10' stroke-width='0.9' stroke-linejoin='round'><path d='M12 0v10' stroke='#b8862a' stroke-width='1.4' stroke-linecap='round'/><g transform='translate(0 6)'><path d='M12 4.5c-3.6 0-5.6 2.7-5.6 6.4v3.6L4.5 17.6h15l-1.9-3.1v-3.6c0-3.7-2-6.4-5.6-6.4z' fill='#f0c050'/><circle cx='12' cy='19.6' r='1.9' fill='#f0c050'/><path d='M12 4.5c-1.4-2.6-4.4-2.4-4.6-.6 1.5.4 3 .6 4.6.6zm0 0c1.4-2.6 4.4-2.4 4.6-.6-1.5.4-3 .6-4.6.6z' fill='#d9534a'/><path d='M8.2 9.5c.6-1.7 1.8-2.6 3.3-2.9' fill='none' stroke='#fff3cf' stroke-width='1.2' stroke-linecap='round'/></g></svg>",
    // Top teachers' panel turns light mint in dark mode, so the bell deepens to stay visible.
    dark:
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 31' stroke='#3f2a06' stroke-width='1.1' stroke-linejoin='round'><path d='M12 0v10' stroke='#7a5512' stroke-width='1.4' stroke-linecap='round'/><g transform='translate(0 6)'><path d='M12 4.5c-3.6 0-5.6 2.7-5.6 6.4v3.6L4.5 17.6h15l-1.9-3.1v-3.6c0-3.7-2-6.4-5.6-6.4z' fill='#d8951f'/><circle cx='12' cy='19.6' r='1.9' fill='#d8951f'/><path d='M12 4.5c-1.4-2.6-4.4-2.4-4.6-.6 1.5.4 3 .6 4.6.6zm0 0c1.4-2.6 4.4-2.4 4.6-.6-1.5.4-3 .6-4.6.6z' fill='#c9372d'/><path d='M8.2 9.5c.6-1.7 1.8-2.6 3.3-2.9' fill='none' stroke='#fff3cf' stroke-width='1.2' stroke-linecap='round'/></g></svg>",
  },
};

/* Ornaments drawn with a string that hang from the heading's last letter. */
const HANGING = new Set<Icon>(["bauble", "bell"]);

const dataUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

function iconStyle(icon: Icon): CSSProperties {
  const { light, dark } = ICON_SVGS[icon];
  return {
    "--winter-icon": dataUrl(light),
    "--winter-icon-dark": dataUrl(dark ?? light),
  } as CSSProperties;
}

const CAP_TILES = 28;
const CAP_FILL =
  "M0 0H96V9C90 9 88 11 86 15C85 18 81 18 80 15C79 11 76 10 70 10C60 10 56 12 52 12C48 12 46 10 40 10C34 10 32 12 31 17C30 21 25 21 25 17C24 12 20 10 14 10C8 10 4 9 0 9Z";
const CAP_EDGE =
  "M0 9C4 9 8 10 14 10C20 10 24 12 25 17C25 21 30 21 31 17C32 12 34 10 40 10C46 10 48 12 52 12C56 12 60 10 70 10C76 10 79 11 80 15C81 18 85 18 86 15C88 11 90 9 96 9";

/* Snow covering a panel's top edge, with drips, built from repeated tiles and
   clipped to the panel's corner radius. Also used on the footer by WinterSiteLayer. */
export function SnowCap({ className, full = false }: { className?: string; full?: boolean }) {
  return (
    <div className={`${styles.cap} ${full ? styles.capFooter : ""} ${className ?? ""}`}>
      {Array.from({ length: CAP_TILES }, (_, i) => (
        <svg key={i} className={styles.capTile} viewBox="0 0 96 24" focusable="false">
          <path className={styles.capShade} d={CAP_FILL} transform="translate(0 2)" />
          <path className={styles.capFill} d={CAP_FILL} />
          <path className={styles.capEdge} d={CAP_EDGE} />
        </svg>
      ))}
    </div>
  );
}

/* Three wrapped gifts sitting on the section's bottom edge. */
function GiftPile() {
  return (
    <svg className={styles.gifts} viewBox="0 0 92 50" focusable="false">
      <g className={styles.giftInk}>
        <rect className={styles.giftSage} x={4} y={20} width={34} height={29} rx={2.5} />
        <rect className={styles.giftSageLid} x={1.5} y={15} width={39} height={8} rx={2} />
        <rect className={styles.ribbonRed} x={18} y={15} width={6} height={34} />
        <path className={styles.ribbonRed} d="M21 15C10 4 6 14 21 15C36 14 32 4 21 15Z" />
        <rect className={styles.giftCoral} x={44} y={12} width={30} height={37} rx={2.5} />
        <rect className={styles.giftCoralLid} x={41.5} y={7} width={35} height={8} rx={2} />
        <rect className={styles.ribbonCream} x={56} y={7} width={6} height={42} />
        <path className={styles.ribbonCream} d="M59 7C49 -2 45 8 59 7C73 8 69 -2 59 7Z" />
        <rect className={styles.giftButter} x={68} y={30} width={22} height={19} rx={2} />
        <rect className={styles.giftButterLid} x={66.5} y={26.5} width={25} height={6} rx={1.5} />
        <rect className={styles.ribbonBlue} x={76.5} y={26.5} width={5} height={22.5} />
      </g>
    </svg>
  );
}

type Variant = "exams" | "ugc" | "mockTests" | "featured" | "news" | "notes" | "teachers" | "app" | "join";

const VARIANTS: Record<Variant, { icon?: Icon; cap?: string | true; gifts?: boolean }> = {
  exams: { icon: "bauble" },
  ugc: { cap: true },
  mockTests: { icon: "holly" },
  featured: { icon: "snowflake", cap: styles.capFeatured },
  news: { icon: "candyCane" },
  notes: { icon: "gift" },
  teachers: { icon: "bell", cap: styles.capTeachers },
  app: { cap: styles.capApp },
  join: { icon: "holly", gifts: true },
};

/**
 * Winter / Christmas accents for one homepage section, laid over it without
 * touching the section's own component: an icon after the section's h2 (or an
 * ornament hanging from its last letter),
 * a snow cap on the top edge of panel sections, and gifts at the foot of Join
 * Testkart. Renders the section alone when the theme is off.
 */
export function WinterSection({ variant, children }: { variant: Variant; children: ReactNode }) {
  if (!WINTER_THEME_ENABLED) return <>{children}</>;
  const { icon, cap, gifts } = VARIANTS[variant];
  return (
    <div
      className={`${styles.wrap} ${icon ? styles.withIcon : ""} ${icon ? styles[icon] ?? "" : ""} ${icon && HANGING.has(icon) ? styles.hang : ""}`}
      style={icon ? iconStyle(icon) : undefined}
    >
      {children}
      {cap && <SnowCap className={cap === true ? undefined : cap} />}
      {gifts && <GiftPile />}
    </div>
  );
}
