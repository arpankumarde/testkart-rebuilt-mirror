import React from "react";
import type { DwarfId } from "../helpers/luckyDwarfs";
import styles from "./DwarfGiftArt.module.css";

export type GiftPhase = "unlocking" | "open";

const WRAPS: Record<DwarfId, { box: string; lid: string; mark: string }> = {
  dawn: { box: "#C4852A", lid: "#E3A53F", mark: "#DB9A38" },
  notely: { box: "#2F6B5B", lid: "#3F8875", mark: "#3B7D6B" },
  tick: { box: "#3E6590", lid: "#5480B0", mark: "#4B749F" },
  chai: { box: "#92313C", lid: "#B5434F", mark: "#A63C48" },
  quill: { box: "#66558A", lid: "#8370A8", mark: "#75649A" },
  atlas: { box: "#567335", lid: "#719448", mark: "#64843F" },
  topper: { box: "#A34B64", lid: "#C5667F", mark: "#B55A73" },
};

const RIBBON = "#FFF1CF";
const RIBBON_DARK = "#E9CF95";

export const GoldenKey: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 64 28" className={className} aria-hidden="true" focusable="false">
    <path d="M22 11H58V24H51V17H46V22H39V17H22Z" fill="#F0BC4E" />
    <circle cx="14" cy="14" r="9.500" fill="none" stroke="#F0BC4E" strokeWidth="6" />
    <path d="M8 8.500A8 8 0 0 1 14 5.500" fill="none" stroke="#FFF1CF" strokeWidth="2.500" strokeLinecap="round" />
  </svg>
);

/** The big locked gift. While unlocking, the golden key flies in and turns; open throws the lid. */
export const DwarfGiftArt: React.FC<{ dwarf: DwarfId; phase: GiftPhase; className?: string }> = ({ dwarf, phase, className }) => {
  const wrap = WRAPS[dwarf];
  const open = phase === "open";
  return (
    <svg
      viewBox="0 0 260 260"
      className={[styles.gift, open ? styles.open : styles.unlocking, className].filter(Boolean).join(" ")}
      aria-hidden="true"
      focusable="false"
    >
      {open ? (
        <g className={styles.rays}>
          {[-72, -48, -24, 0, 24, 48, 72].map((angle, i) => (
            <path
              key={angle}
              d={i % 2 ? "M130 126L112 -52Q130 -58 148 -52Z" : "M130 126L114 -14Q130 -19 146 -14Z"}
              fill={i % 2 ? "#F2C66D" : "#E3A53F"}
              transform={`rotate(${angle} 130 126)`}
            />
          ))}
          <path d="M58 126A72 72 0 0 1 202 126Z" fill="#F9DF9F" />
          <path d="M88 126A42 42 0 0 1 172 126Z" fill="#FFF6DC" />
        </g>
      ) : null}
      <ellipse cx="130" cy="246" rx="112" ry="10" fill="#B9CFD5" />
      <g className={styles.box}>
        <rect x="46" y="124" width="168" height="120" rx="10" fill={wrap.box} />
        <g fill={wrap.mark}>
          <circle cx="72" cy="158" r="8" /><circle cx="98" cy="186" r="8" /><circle cx="70" cy="216" r="8" />
          <circle cx="188" cy="158" r="8" /><circle cx="164" cy="190" r="8" /><circle cx="190" cy="218" r="8" />
        </g>
        <rect x="114" y="124" width="32" height="120" fill={RIBBON} />
        {open ? <rect x="54" y="120" width="152" height="14" rx="6" fill="#33201A" /> : null}
        <circle cx="130" cy="188" r="25" fill="#C4852A" />
        <circle cx="130" cy="186" r="22" fill="#F0BC4E" />
        <path d="M130 174A7.500 7.500 0 0 1 134 188L137 200H123L126 188A7.500 7.500 0 0 1 130 174Z" fill="#33201A" />
        <g className={styles.lid}>
          <rect x="34" y="96" width="192" height="38" rx="9" fill={wrap.lid} />
          <rect x="112" y="96" width="36" height="38" fill={RIBBON} />
          <path d="M130 96C112 52 58 44 62 76C64 94 104 98 130 96Z" fill={RIBBON} />
          <path d="M130 96C148 52 202 44 198 76C196 94 156 98 130 96Z" fill={RIBBON} />
          <path d="M122 88C108 70 82 64 80 76C80 86 104 90 122 88ZM138 88C152 70 178 64 180 76C180 86 156 90 138 88Z" fill={RIBBON_DARK} />
          <rect x="116" y="80" width="28" height="22" rx="8" fill={RIBBON_DARK} />
        </g>
      </g>
      {!open ? (
        <g className={styles.key}>
          <g className={styles.keyTurn}>
            <path d="M136 182H190V190H136ZM140 190H147V199H140ZM152 190H158V196H152Z" fill="#FFE2A0" stroke="#8A5A12" strokeWidth="2.500" strokeLinejoin="round" />
            <circle cx="204" cy="186" r="13" fill="none" stroke="#8A5A12" strokeWidth="12" />
            <circle cx="204" cy="186" r="13" fill="none" stroke="#FFE2A0" strokeWidth="7" />
          </g>
        </g>
      ) : null}
    </svg>
  );
};
