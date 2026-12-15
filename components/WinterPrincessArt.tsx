import React from "react";
import styles from "./WinterPrincessArt.module.css";

const GOLD = "#F0BC4E";
const GOLD_DARK = "#8A5A12";
const FUR = "#FFFDF8";
const FUR_SHADE = "#C9D8DC";
const GOWN = "#B5434F";
const GOWN_DARK = "#92313C";
const HAIR = "#4A2F2A";
const HAIR_DARK = "#2F1D1A";
const INK = "#2F2320";
const GLASS = "#C4E6F0";
const GLASS_DARK = "#5C98AB";

/** The snow princess with the golden key and glass slippers. Original artwork, drawn as decorative inline SVG. */
export const WinterPrincessArt: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 160 262"
    className={className ? `${styles.princess} ${className}` : styles.princess}
    aria-hidden="true"
    focusable="false"
  >
    <ellipse cx="80" cy="254" rx="66" ry="7" fill="#A9C2CA" />
    <g fill={GLASS} stroke={GLASS_DARK} strokeWidth="2">
      <path className={styles.slipperLeft} d="M48 254C46 244 60 240 72 246V254Z" />
      <path className={styles.slipperRight} d="M112 254C114 244 100 240 88 246V254Z" />
    </g>

    <g className={styles.body}>
      <path d="M58 94C32 114 20 172 14 234Q80 248 146 234C140 172 128 114 102 94Z" fill="#2F6672" />
      <path d="M58 94C32 114 20 172 14 234L28 237C32 180 44 130 62 104ZM102 94C128 114 140 172 146 234L132 237C128 180 116 130 98 104Z" fill="#3F7F8C" />

      <g className={styles.skirt}>
        <path d="M63 122C54 152 40 200 33 238Q80 252 127 238C120 200 106 152 97 122Z" fill={GOWN} />
        <path d="M72 128C67 164 60 206 57 243M88 128C93 164 100 206 103 243" fill="none" stroke={GOWN_DARK} strokeWidth="3.500" strokeLinecap="round" />
        <path d="M80 206V224M72 210.500L88 219.500M88 210.500L72 219.500M47 212V224M42 215L52 221M52 215L42 221M113 212V224M108 215L118 221M118 215L108 221" stroke="#FBE3DC" strokeWidth="2.500" strokeLinecap="round" />
        <path d="M34 233Q80 247 126 233L129 243Q80 258 31 243Z" fill={FUR} stroke={FUR_SHADE} strokeWidth="2" strokeLinejoin="round" />
      </g>

      <path d="M61 96C59 108 60 116 63 125H97C100 116 101 108 99 96Q80 88 61 96Z" fill={GOWN} />
      <rect x="61" y="119" width="38" height="9" rx="4" fill={GOLD} />

      <path d="M98 104Q114 116 113 136" fill="none" stroke={GOWN_DARK} strokeWidth="14" strokeLinecap="round" />
      <circle cx="113" cy="142" r="7" fill={FUR} stroke={FUR_SHADE} strokeWidth="2" />

      <g className={styles.keyArm}>
        <g fill="none" strokeLinecap="round">
          <path d="M26 46V72M26 62H34M26 69H33" stroke={GOLD_DARK} strokeWidth="9" />
          <circle cx="26" cy="35" r="9" stroke={GOLD_DARK} strokeWidth="9" />
          <path d="M26 46V72M26 62H34M26 69H33" stroke={GOLD} strokeWidth="5" />
          <circle cx="26" cy="35" r="9" stroke={GOLD} strokeWidth="5" />
        </g>
        <path d="M63 104Q42 108 30 86" fill="none" stroke={GOWN_DARK} strokeWidth="14" strokeLinecap="round" />
        <circle cx="27" cy="79" r="7.500" fill={FUR} stroke={FUR_SHADE} strokeWidth="2" />
      </g>

      <g className={styles.head}>
        <path d="M49 54C44 14 116 14 111 54C114 74 108 88 99 94H61C52 88 46 74 49 54Z" fill={HAIR_DARK} />
        <rect x="73" y="74" width="14" height="20" fill="#B27A53" />
        <ellipse cx="80" cy="56" rx="26" ry="26" fill="#CF9670" />
        <ellipse cx="63" cy="66" rx="5.500" ry="4" fill="#C1745B" />
        <ellipse cx="97" cy="66" rx="5.500" ry="4" fill="#C1745B" />
        <g className={styles.eyes}>
          <circle cx="70" cy="58" r="4" fill={INK} />
          <circle cx="90" cy="58" r="4" fill={INK} />
          <circle cx="71.400" cy="56.600" r="1.400" fill="#FFFFFF" />
          <circle cx="91.400" cy="56.600" r="1.400" fill="#FFFFFF" />
          <path d="M66 56L62.500 53M94 56L97.500 53" stroke={INK} strokeWidth="2" strokeLinecap="round" />
        </g>
        <path d="M66 48Q70 45.500 74 47.500M86 47.500Q90 45.500 94 48" fill="none" stroke={HAIR_DARK} strokeWidth="2" strokeLinecap="round" />
        <path d="M78 64Q80 66 82 64" fill="none" stroke="#A9664A" strokeWidth="2" strokeLinecap="round" />
        <path d="M71 70Q80 73 89 70Q87 78.500 80 78.500Q73 78.500 71 70Z" fill="#7A2230" />
        <path d="M52 60C52 40 64 32 81 38C98 32 108 40 108 60C114 40 106 22 80 22C54 22 46 40 52 60Z" fill={HAIR} />
        <path d="M60 30L62 12L72 22L80 4L88 22L98 12L100 30Q80 23 60 30Z" fill={GOLD} stroke={GOLD_DARK} strokeWidth="2" strokeLinejoin="round" />
        <circle cx="80" cy="19" r="3.500" fill={GLASS} stroke={GLASS_DARK} strokeWidth="1.500" />
      </g>

      <path d="M54 100C54 90 66 88 80 90C94 88 106 90 106 100C106 110 94 111 80 110C66 111 54 110 54 100Z" fill={FUR} stroke={FUR_SHADE} strokeWidth="2" />
      <circle cx="80" cy="107" r="5" fill={GOLD} stroke={GOLD_DARK} strokeWidth="1.500" />

      <g className={styles.braid}>
        {[88, 101, 114, 127].map((y, i) => (
          <ellipse key={y} cx={106 + (i % 2)} cy={y} rx={9 - i * 0.6} ry="8" fill={HAIR} stroke={HAIR_DARK} strokeWidth="2" />
        ))}
        <path d="M101 136L107 151L112 136Z" fill={HAIR} />
        <rect x="100" y="132" width="13" height="6" rx="3" fill={GOLD} />
      </g>
    </g>

    <g fill={GOLD} stroke={GOLD_DARK} strokeWidth="1">
      <path className={styles.glint} d="M6 22L8 28L14 30L8 32L6 38L4 32L-2 30L4 28Z" />
      <path className={styles.glint} d="M44 10L45.500 14.500L50 16L45.500 17.500L44 22L42.500 17.500L38 16L42.500 14.500Z" />
      <path className={styles.glint} d="M4 56L5.500 60.500L10 62L5.500 63.500L4 68L2.500 63.500L-2 62L2.500 60.500Z" />
    </g>
  </svg>
);
