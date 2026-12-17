import React, { useId } from "react";
import { DWARF_IDS, type DwarfId } from "../helpers/luckyDwarfs";
import styles from "./DwarfArt.module.css";

export type DwarfMood = "idle" | "chosen" | "cheer" | "asleep";

type HatShape = "floppy" | "tall" | "crooked";
type HairShape = "round" | "pointed" | "forked" | "curly" | "braids";

type Look = {
  skin: string;
  cheek: string;
  nose: string;
  hair: string;
  hairDark: string;
  hairShape: HairShape;
  hat: string;
  hatDark: string;
  hatTrim: string;
  hatShape: HatShape;
  coat: string;
  coatDark: string;
};

const LOOKS: Record<DwarfId, Look> = {
  dawn: { skin: "#D39C74", cheek: "#C47A5C", nose: "#BF7F5B", hair: "#5A3825", hairDark: "#43281A", hairShape: "braids", hat: "#E3A53F", hatDark: "#C4852A", hatTrim: "#FFF1CF", hatShape: "floppy", coat: "#6F8F6D", coatDark: "#55724F" },
  notely: { skin: "#E8BA95", cheek: "#DB8F74", nose: "#D9977A", hair: "#8A5535", hairDark: "#6B3F26", hairShape: "forked", hat: "#3F8875", hatDark: "#2F6B5B", hatTrim: "#D6EBDD", hatShape: "tall", coat: "#C8725B", coatDark: "#A55743" },
  tick: { skin: "#B27A53", cheek: "#9E5B42", nose: "#9A6342", hair: "#C9CED1", hairDark: "#A3ABB0", hairShape: "pointed", hat: "#5480B0", hatDark: "#3E6590", hatTrim: "#DCE9F5", hatShape: "crooked", coat: "#93714C", coatDark: "#745636" },
  chai: { skin: "#DDA982", cheek: "#CC7D65", nose: "#CB8768", hair: "#FFFFFF", hairDark: "#CBDADF", hairShape: "round", hat: "#B5434F", hatDark: "#92313C", hatTrim: "#FBE3DC", hatShape: "floppy", coat: "#4D7F8A", coatDark: "#38636D" },
  quill: { skin: "#99653F", cheek: "#84452F", nose: "#82512F", hair: "#2F2830", hairDark: "#1D181F", hairShape: "braids", hat: "#8370A8", hatDark: "#66558A", hatTrim: "#E9E2F5", hatShape: "tall", coat: "#C98A3F", coatDark: "#A56C2A" },
  atlas: { skin: "#C48B61", cheek: "#AE6A4C", nose: "#AC714C", hair: "#43332B", hairDark: "#2D211B", hairShape: "curly", hat: "#719448", hatDark: "#567335", hatTrim: "#E8F0D2", hatShape: "crooked", coat: "#A9563F", coatDark: "#86402D" },
  topper: { skin: "#EFC6A5", cheek: "#E3977F", nose: "#DFA088", hair: "#D07C3E", hairDark: "#AC602A", hairShape: "round", hat: "#C5667F", hatDark: "#A34B64", hatTrim: "#FBE1E6", hatShape: "tall", coat: "#416C8B", coatDark: "#2F526C" },
};

const OUTLINE = "#2F2320";
const FUR = "#FFFDF8";
const FUR_SHADE = "#D5E2E5";

const HATS: Record<HatShape, { path: string; fold: string; tip: [number, number] }> = {
  floppy: {
    path: "M45 92C46 60 60 33 84 20C102 10 124 15 131 34C118 29 109 35 109 50C109 66 115 78 115 92Z",
    fold: "M109 50C109 35 118 29 131 34C124 22 112 20 104 25C97 31 98 41 101 50C104 64 104 78 104 92H115C115 78 109 66 109 50Z",
    tip: [132, 40],
  },
  tall: {
    path: "M45 92C52 60 66 30 81 4C96 30 109 60 115 92Z",
    fold: "M81 4C96 30 109 60 115 92H99C97 62 90 32 81 4Z",
    tip: [81, 6],
  },
  crooked: {
    path: "M45 92C45 66 56 48 71 41C67 29 76 17 95 14C91 23 95 31 102 39C112 52 115 74 115 92Z",
    fold: "M95 14C91 23 95 31 102 39C112 52 115 74 115 92H102C103 72 99 56 89 46C82 38 84 24 95 14Z",
    tip: [96, 13],
  },
};

const BEARDS: Record<Exclude<HairShape, "braids">, string> = {
  round: "M49 106C44 142 56 169 80 171C104 169 116 142 111 106C106 121 96 125 80 125C64 125 54 121 49 106Z",
  pointed: "M49 106C45 136 62 158 80 186C98 158 115 136 111 106C106 121 96 125 80 125C64 125 54 121 49 106Z",
  forked: "M49 106C45 140 52 164 65 181C69 171 75 164 80 160C85 164 91 171 95 181C108 164 115 140 111 106C106 121 96 125 80 125C64 125 54 121 49 106Z",
  curly: "M49 106C39 114 40 126 47 130C40 141 49 152 58 151C57 164 72 169 80 162C88 169 103 164 102 151C111 152 120 141 113 130C120 126 121 114 111 106C106 121 96 125 80 125C64 125 54 121 49 106Z",
};

function HatPattern({ id, color }: { id: DwarfId; color: string }) {
  switch (id) {
    case "dawn":
      return (
        <g stroke={color} strokeWidth="3.5" strokeLinecap="round">
          <circle cx="76" cy="60" r="8" fill={color} stroke="none" />
          <path d="M76 44V47M76 73V76M60 60H63M89 60H92M65 49L67 51M85 69L87 71M87 49L85 51M67 69L65 71" />
        </g>
      );
    case "notely":
      return <path d="M50 74H112M56 56H106M64 38H98" stroke={color} strokeWidth="6" />;
    case "tick":
      return <path d="M42 76L54 64L66 76L78 64L90 76L102 64L118 76" fill="none" stroke={color} strokeWidth="5" strokeLinejoin="round" />;
    case "chai":
      return (
        <g fill={color}>
          <circle cx="60" cy="74" r="4.5" /><circle cx="78" cy="66" r="4.5" /><circle cx="96" cy="76" r="4.5" />
          <circle cx="70" cy="48" r="4.5" /><circle cx="90" cy="46" r="4.5" /><circle cx="86" cy="28" r="4" />
        </g>
      );
    case "quill":
      return <path d="M80 42L84.5 53.5L97 54.5L87.500 62.500L90.500 74.500L80 68L69.500 74.500L72.500 62.500L63 54.500L75.500 53.500Z" fill={color} />;
    case "atlas":
      return (
        <g>
          <rect x="60" y="56" width="24" height="22" rx="3" fill={color} transform="rotate(-8 72 67)" />
          <path d="M62 60L82 57M64 76L84 73" stroke="#567335" strokeWidth="2.5" strokeDasharray="4 3" />
        </g>
      );
    default:
      return <path d="M52 78L64 60L76 78L88 60L100 78L112 60M68 42L80 24L92 42" fill="none" stroke={color} strokeWidth="5" strokeLinejoin="round" />;
  }
}

function Prop({ id }: { id: DwarfId }) {
  switch (id) {
    case "dawn":
      return (
        <g>
          <path d="M117 184A9 10 0 0 1 135 184" fill="none" stroke={OUTLINE} strokeWidth="3" />
          <rect x="113" y="182" width="26" height="29" rx="5" fill="#4A3B2E" />
          <rect x="117" y="187" width="18" height="19" rx="3" fill="#FBDD93" />
          <path className={styles.flame} d="M126 190C131 196 130 203 126 203C122 203 121 196 126 190Z" fill="#DE7B34" />
        </g>
      );
    case "notely":
      return (
        <g transform="rotate(8 128 176)">
          <rect x="111" y="156" width="34" height="42" rx="4" fill="#2F6B5B" />
          <rect x="116" y="160" width="26" height="34" rx="2" fill={FUR} />
          <path d="M120 168H138M120 175H138M120 182H131" stroke="#5B7C88" strokeWidth="2.500" strokeLinecap="round" />
        </g>
      );
    case "tick":
      return (
        <g>
          <rect x="124" y="154" width="9" height="8" rx="2" fill="#6E5320" />
          <circle cx="128.500" cy="178" r="18" fill="#E2B04A" />
          <circle cx="128.500" cy="178" r="13" fill={FUR} />
          <path className={styles.hand} d="M128.500 178V169" stroke="#B5434F" strokeWidth="3" strokeLinecap="round" />
          <path d="M128.500 178H134" stroke={OUTLINE} strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case "chai":
      return (
        <g>
          <path className={styles.steam} d="M122 156C118 150 126 146 122 139M133 156C129 150 137 146 133 139" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
          <path d="M112 162H143L138 196H117Z" fill="#B9623F" />
          <path d="M112 162H143L142 170H113Z" fill="#D88A5E" />
          <ellipse cx="127.500" cy="162" rx="15.500" ry="4" fill="#6B3A22" />
        </g>
      );
    case "quill":
      return (
        <g>
          <path d="M122 194C126 170 134 146 150 130C156 150 150 172 128 182Z" fill={FUR} />
          <path d="M122 200C127 176 136 154 148 136" fill="none" stroke="#66558A" strokeWidth="2.500" strokeLinecap="round" />
          <path d="M133 164L146 160M130 173L142 170M138 152L150 148" stroke="#B9AFCF" strokeWidth="2" />
        </g>
      );
    case "atlas":
      return (
        <g>
          <path d="M119 204H142M130 204V194" stroke="#6B4423" strokeWidth="5" strokeLinecap="round" />
          <circle cx="130" cy="175" r="18" fill="#8CC4D6" />
          <path d="M117 168C122 158 130 160 133 164C136 168 129 172 131 177C127 183 118 178 117 168ZM136 180C140 175 146 177 146 180C143 188 138 190 134 189C133 186 134 183 136 180Z" fill="#719448" />
          <path d="M116 160A21 21 0 0 0 137 195" fill="none" stroke="#C98A3F" strokeWidth="3.500" strokeLinecap="round" />
        </g>
      );
    default:
      return (
        <g>
          <path d="M113 158C104 158 106 174 118 174M144 158C153 158 151 174 139 174" fill="none" stroke="#C4852A" strokeWidth="4" />
          <path d="M112 152H145C145 172 139 182 128.500 182C118 182 112 172 112 152Z" fill="#F0BC4E" />
          <path d="M128.500 158L131 163L136.500 163.500L132.500 167L133.500 172.500L128.500 169.500L123.500 172.500L124.500 167L120.500 163.500L126 163Z" fill="#8A5A12" />
          <path d="M126 182H131V190H138V196H119V190H126Z" fill="#C4852A" />
        </g>
      );
  }
}

function Eyes({ mood }: { mood: DwarfMood }) {
  if (mood === "asleep") {
    return <path d="M63 109Q69 114 75 109M85 109Q91 114 97 109" fill="none" stroke={OUTLINE} strokeWidth="3" strokeLinecap="round" />;
  }
  if (mood === "cheer") {
    return <path d="M63 111Q69 102 75 111M85 111Q91 102 97 111" fill="none" stroke={OUTLINE} strokeWidth="3.500" strokeLinecap="round" />;
  }
  return (
    <g className={styles.eyes}>
      <circle cx="69" cy="108" r="4.500" fill={OUTLINE} />
      <circle cx="91" cy="108" r="4.500" fill={OUTLINE} />
      <circle cx="70.500" cy="106.500" r="1.600" fill="#FFFFFF" />
      <circle cx="92.500" cy="106.500" r="1.600" fill="#FFFFFF" />
    </g>
  );
}

function Braid({ x, look }: { x: number; look: Look }) {
  return (
    <g>
      {[122, 135, 148].map((y) => (
        <ellipse key={y} cx={x} cy={y} rx="10" ry="8.500" fill={look.hair} stroke={look.hairDark} strokeWidth="2" />
      ))}
      <rect x={x - 7} y="154" width="14" height="6" rx="3" fill={look.hatTrim} />
      <path d={`M${x - 6} 160L${x} 173L${x + 6} 160Z`} fill={look.hair} />
    </g>
  );
}

type Props = {
  id: DwarfId;
  mood?: DwarfMood;
  /** Hides the wrapped gift tucked behind the dwarf, once it has been opened or shown elsewhere. */
  withGift?: boolean;
  /** Hides what the dwarf holds, for where only the head and shoulders show. */
  withProp?: boolean;
  className?: string;
};

/** One of the seven dwarfs, drawn as inline SVG. Decorative: the label beside it carries the name. */
export const DwarfArt: React.FC<Props> = ({ id, mood = "idle", withGift = true, withProp = true, className }) => {
  const look = LOOKS[id];
  const hat = HATS[look.hatShape];
  const clip = `hat${useId().replace(/:/g, "")}`;
  const delay = `${DWARF_IDS.indexOf(id) * -0.7}s`;
  const happy = mood === "chosen" || mood === "cheer";

  return (
    <svg
      viewBox="-4 -6 168 226"
      className={[styles.dwarf, styles[mood], className].filter(Boolean).join(" ")}
      style={{ "--dwarf-delay": delay } as React.CSSProperties}
      aria-hidden="true"
      focusable="false"
    >
      <ellipse cx="80" cy="211" rx="66" ry="7" fill="#B9CFD5" />
      {withGift ? (
        <g transform="rotate(-7 26 188)">
          <rect x="4" y="168" width="44" height="40" rx="4" fill={look.hat} />
          <rect x="1" y="161" width="50" height="12" rx="4" fill={look.hatDark} />
          <rect x="22" y="161" width="9" height="47" fill={look.hatTrim} />
          <path d="M26 161C14 146 8 158 26 161C44 158 38 146 26 161Z" fill={look.hatTrim} stroke={look.hatDark} strokeWidth="2" />
        </g>
      ) : null}

      <g>
        <path d="M48 196H76V211H44C40 211 40 200 48 196Z" fill="#4E3324" />
        <path d="M112 196H84V211H116C120 211 120 200 112 196Z" fill="#4E3324" />
        <rect x="46" y="192" width="31" height="8" rx="4" fill={FUR} />
        <rect x="83" y="192" width="31" height="8" rx="4" fill={FUR} />
      </g>

      <g className={styles.upper}>
        <path d="M50 138C38 160 38 186 42 197H118C122 186 122 160 110 138C98 128 62 128 50 138Z" fill={look.coat} />
        <path d="M80 130V197" stroke={look.coatDark} strokeWidth="3" />
        <rect x="40" y="173" width="80" height="11" fill={OUTLINE} />
        <rect x="71" y="169" width="18" height="19" rx="4" fill="#EDBB55" />
        <rect x="76" y="174" width="8" height="9" rx="1.500" fill={OUTLINE} />

        <g className={styles.armLeft}>
          <path d="M52 148L35 170" stroke={look.coatDark} strokeWidth="19" strokeLinecap="round" />
          <path d="M41 162L34 171" stroke={FUR} strokeWidth="21" />
          <circle cx="31" cy="176" r="10.500" fill={look.hatDark} />
        </g>

        <path d="M108 148L120 166" stroke={look.coatDark} strokeWidth="19" strokeLinecap="round" />
        {withProp ? <Prop id={id} /> : null}
        <circle cx="117" cy="178" r="10" fill={look.hatDark} />

        <g className={styles.head}>
          {look.hairShape === "braids" ? (
            <path d="M44 92C38 112 42 128 52 132H108C118 128 122 112 116 92Z" fill={look.hairDark} />
          ) : null}
          <circle cx="49" cy="111" r="8" fill={look.nose} />
          <circle cx="111" cy="111" r="8" fill={look.nose} />
          <ellipse cx="80" cy="110" rx="32" ry="28" fill={look.skin} />
          <ellipse cx="61" cy="118" rx="7" ry="5" fill={look.cheek} />
          <ellipse cx="99" cy="118" rx="7" ry="5" fill={look.cheek} />

          {look.hairShape === "braids" ? (
            <>
              <path d="M48 104C52 92 66 94 80 100C94 94 108 92 112 104C112 94 108 88 100 86H60C52 88 48 94 48 104Z" fill={look.hair} />
              {happy ? (
                <path d="M69 123Q80 126 91 123Q89 135 80 135Q71 135 69 123Z" fill="#6B2430" />
              ) : (
                <path d="M71 125Q80 132 89 125" fill="none" stroke={OUTLINE} strokeWidth="3" strokeLinecap="round" />
              )}
              <Braid x={47} look={look} />
              <Braid x={113} look={look} />
            </>
          ) : (
            <>
              <path d={BEARDS[look.hairShape]} fill={look.hair} />
              <path d="M66 146Q68 154 66 161M80 148V160M94 146Q92 154 94 161" fill="none" stroke={look.hairDark} strokeWidth="2.500" strokeLinecap="round" />
              {happy ? (
                <path d="M69 130H91Q89 143 80 143Q71 143 69 130Z" fill="#6B2430" />
              ) : (
                <path d="M73 134Q80 139 87 134" fill="none" stroke={look.hairShape === "curly" ? "#EBCDB4" : OUTLINE} strokeWidth="3" strokeLinecap="round" />
              )}
              <path d="M80 121C73 116 60 119 53 131C64 136 75 134 80 128C85 134 96 136 107 131C100 119 87 116 80 121Z" fill={look.hair} stroke={look.hairDark} strokeWidth="2" strokeLinejoin="round" />
            </>
          )}

          <Eyes mood={mood} />
          <ellipse cx="80" cy="117" rx="8" ry="6.500" fill={look.nose} />

          <g className={styles.hat}>
            <clipPath id={clip}>
              <path d={hat.path} />
            </clipPath>
            <path d={hat.path} fill={look.hat} />
            <path d={hat.fold} fill={look.hatDark} />
            <g clipPath={`url(#${clip})`}>
              <HatPattern id={id} color={look.hatTrim} />
            </g>
            <circle cx={hat.tip[0]} cy={hat.tip[1]} r="9.500" fill={FUR} stroke={FUR_SHADE} strokeWidth="2" />
          </g>
          <path d="M44 82C36 82 36 98 45 99C52 103 60 102 66 100C74 104 86 104 94 100C100 102 108 103 115 99C124 98 124 82 116 82C106 78 96 79 90 81C82 78 74 78 68 81C62 78 52 79 44 82Z" fill={FUR} stroke={FUR_SHADE} strokeWidth="2" />
        </g>
      </g>
    </svg>
  );
};
