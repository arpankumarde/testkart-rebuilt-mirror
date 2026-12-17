import React, { useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { DwarfArt } from "./DwarfArt";
import { DWARFS, luckyDwarfPath, sectionDwarf, type DwarfId, type SectionSpot } from "../helpers/luckyDwarfs";
import { useDwarfInvite, useSectionDwarf } from "../helpers/useDwarfPeek";
import styles from "./LuckyDwarfSectionPeek.module.css";

/** Add to the className of the element the dwarf is placed in. */
export const sectionPeekHost = styles.host;

/** A dwarf holding on to a section's top edge. The pill beside it needs room, so phones get the dwarf alone. */
export const LuckyDwarfSectionPeekView: React.FC<{ id: DwarfId; spot: SectionSpot; onPlay: () => void }> = ({ id, spot, onPlay }) => {
  const windowRef = useRef<HTMLSpanElement>(null);
  const up = useSectionDwarf(windowRef);
  return (
    <button
      type="button"
      className={[styles.peek, styles[spot], up ? styles.up : ""].filter(Boolean).join(" ")}
      onClick={onPlay}
      aria-label={`A gift for you! Play with ${DWARFS[id].name}`}
    >
      <span className={styles.pill} aria-hidden="true">A gift for you!</span>
      <span ref={windowRef} className={styles.window}>
        <span className={styles.rise}>
          <DwarfArt id={id} withGift={false} withProp={false} className={styles.dwarf} />
        </span>
      </span>
      <span className={styles.mittens} aria-hidden="true" />
    </button>
  );
};

/** Pops a dwarf up from behind a section, inviting visitors to the lucky dwarf game until they have played. */
export const LuckyDwarfSectionPeek: React.FC<{ spot: SectionSpot }> = ({ spot }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const inviting = useDwarfInvite();
  if (!inviting) return null;
  const id = sectionDwarf(pathname, spot);
  return <LuckyDwarfSectionPeekView key={pathname} id={id} spot={spot} onPlay={() => navigate(luckyDwarfPath(id))} />;
};