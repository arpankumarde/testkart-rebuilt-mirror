import React from "react";
import styles from "./LuckyDwarfScene.module.css";

type Props = {
  /** "village" shows the cottage behind the seven dwarfs; "clearing" is the open snow for the gift. */
  view: "village" | "clearing";
};

const STARS: [number, number, number][] = [
  [70, 130, 3], [190, 210, 2], [250, 100, 2.5], [350, 176, 2], [390, 92, 3], [300, 262, 2], [505, 268, 2.5],
  [70, 250, 2], [925, 262, 3], [1040, 196, 2], [1070, 90, 2.5], [1100, 262, 2], [1345, 120, 3], [1385, 230, 2],
  [130, 320, 2], [420, 280, 2], [1010, 300, 2.5], [1280, 330, 2],
];

const FLAKES = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  size: 4 + ((i * 7) % 5),
  duration: 11 + ((i * 5) % 9),
  delay: -((i * 17) % 20),
}));

function Pine({ x, y, s, tone }: { x: number; y: number; s: number; tone: "far" | "near" }) {
  const fill = tone === "far" ? "#2C5F69" : "#1F4C50";
  const side = tone === "far" ? "#255059" : "#183E43";
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-7" y="-14" width="14" height="22" fill="#4E3324" />
      <path d="M0 -196L40 -128H22L58 -72H34L76 -10H-76L-34 -72H-58L-22 -128H-40Z" fill={fill} />
      <path d="M0 -196L40 -128H22L58 -72H34L76 -10H0Z" fill={side} />
      <path d="M0 -196L23 -157Q12 -164 4 -154Q-6 -164 -23 -157Z" fill="#EEF5F6" />
      <path d="M-40 -128H-22L-34 -109Q-46 -116 -52 -110ZM36 -106L58 -72H42Q46 -92 30 -96Z" fill="#D5E4E8" />
    </g>
  );
}

function Cottage() {
  return (
    <g className={styles.cottage}>
      <g className={styles.smoke} fill="#5E8790">
        <circle cx="830" cy="238" r="9" /><circle cx="858" cy="232" r="13" /><circle cx="894" cy="238" r="17" />
      </g>
      <rect x="792" y="252" width="38" height="80" fill="#7B4F3A" />
      <path d="M786 252H836V262H786Z" fill="#EEF5F6" />
      <rect x="600" y="372" width="240" height="180" fill="#A8744C" />
      <path d="M600 408H840M600 444H840M600 480H840M600 516H840" stroke="#8D5D3A" strokeWidth="4" />
      <path d="M560 392L720 244L880 392L858 404L720 278L582 404Z" fill="#7D3039" />
      <path d="M600 385L720 276L840 385V400H600Z" fill="#C08A5C" />
      <path d="M548 396L720 236L892 396C886 408 874 408 866 400C856 412 842 406 838 394C826 402 814 392 812 380L720 296L628 380C626 392 614 402 602 394C598 406 584 412 574 400C566 408 554 408 548 396Z" fill="#F4F9FA" />
      <circle cx="720" cy="346" r="24" fill="#5B3826" />
      <circle cx="720" cy="346" r="18" fill="#FBDD93" />
      <path d="M720 328V364M702 346H738" stroke="#5B3826" strokeWidth="5" />
      <path d="M688 552V464A32 32 0 0 1 752 464V552Z" fill="#5B3826" />
      <path d="M696 552V466A24 24 0 0 1 744 466V552Z" fill="#2B606C" />
      <circle cx="736" cy="510" r="4.500" fill="#F0BC4E" />
      <circle cx="720" cy="476" r="13" fill="none" stroke="#5FA287" strokeWidth="8" />
      <path d="M714 488L720 484L726 488L724 496H716Z" fill="#F0BC4E" />
      {[620, 772].map((x) => (
        <g key={x}>
          <rect x={x} y="436" width="50" height="56" rx="4" fill="#5B3826" />
          <rect x={x + 6} y="442" width="38" height="44" fill="#FBDD93" />
          <path d={`M${x + 25} 442V486M${x + 6} 464H${x + 44}`} stroke="#5B3826" strokeWidth="4" />
          <path d={`M${x - 5} 492H${x + 55}V500H${x - 5}Z`} fill="#F4F9FA" />
        </g>
      ))}
    </g>
  );
}

/** The night-time snow scene behind the game. Fixed artwork: identical in light and dark themes. */
export const LuckyDwarfScene: React.FC<Props> = ({ view }) => {
  const village = view === "village";
  return (
    <div className={village ? `${styles.scene} ${styles.village}` : styles.scene} aria-hidden="true">
      <svg className={styles.art} viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" focusable="false">
        <rect width="1440" height="900" fill="#163A44" />
        <g fill="#E3EEF0">
          {STARS.map(([x, y, r], i) => (
            <circle key={i} className={i % 3 === 0 ? styles.star : undefined} cx={x} cy={y} r={r} />
          ))}
        </g>
        <g className={styles.peaks}>
          <path d="M0 470L150 352L262 430L420 300L590 452L760 340L930 450L1090 318L1240 432L1350 366L1440 430V700H0Z" fill="#21505B" />
          <path d="M150 352L190 380L160 392L128 370ZM420 300L474 348L436 372L404 344L378 335ZM1090 318L1134 352L1104 376L1072 346L1052 350ZM760 340L800 362L764 376L730 359Z" fill="#CFE0E4" />
        </g>
        <path d="M0 560C200 480 380 520 560 498C780 470 960 530 1140 494C1270 470 1370 494 1440 520V900H0Z" fill="#3A6D77" />
        {[[70, 566, 0.8], [330, 536, 0.72], [470, 526, 0.6], [985, 530, 0.66], [1130, 528, 0.8], [1390, 540, 0.72]].map(([x, y, s]) => (
          <Pine key={x} x={x} y={y} s={s} tone="far" />
        ))}
        {village ? <Cottage /> : null}
        {[[190, 610, 1.15], [1270, 606, 1.2]].map(([x, y, s]) => (
          <Pine key={x} x={x} y={y} s={s} tone="near" />
        ))}
        {village ? (
          <>
            <path d="M0 586C180 552 420 560 620 548C760 540 900 548 1040 556C1200 566 1330 552 1440 580V900H0Z" fill="#EEF5F6" />
            <path d="M684 549H756C764 590 830 640 900 690C760 720 640 716 520 690C610 640 676 594 684 549Z" fill="#DCE8EB" />
            <path d="M0 690C240 650 420 700 700 690C980 680 1180 650 1440 696V960H0Z" fill="#E2EDEF" />
          </>
        ) : (
          <>
            <path d="M0 640C240 590 470 620 720 612C980 604 1200 590 1440 630V900H0Z" fill="#EEF5F6" />
            <path d="M0 770C300 730 560 770 820 758C1080 746 1260 736 1440 766V900H0Z" fill="#E2EDEF" />
          </>
        )}
      </svg>
      <svg className={styles.moon} viewBox="0 0 124 124" focusable="false">
        <circle cx="62" cy="62" r="62" fill="#FBE9BE" />
        <circle cx="44" cy="46" r="10" fill="#F0D79C" /><circle cx="80" cy="78" r="14" fill="#F0D79C" /><circle cx="84" cy="36" r="6" fill="#F0D79C" />
      </svg>
      <div className={styles.snow}>
        {FLAKES.map((flake, i) => (
          <span
            key={i}
            style={{
              left: `${flake.left}%`,
              width: flake.size,
              height: flake.size,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
};
