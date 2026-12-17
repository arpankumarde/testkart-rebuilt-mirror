import React, { useId } from "react";
import { Sparkles } from "lucide-react";
import { LuckyDwarfSectionPeek, sectionPeekHost } from "./LuckyDwarfSectionPeek";
import { PEEK_ROW_MIN } from "../helpers/luckyDwarfs";
import styles from "./CatalogueFeaturedRow.module.css";

interface CatalogueFeaturedRowProps {
  title: string;
  description?: string;
  /* Replaces the default 1, 2 then 4 column grid, e.g. for cards that need a size container. */
  gridClassName?: string;
  children: React.ReactNode;
}

/** The admin-picked first row of a catalogue hub (/course, /mock-test, /study-notes). */
export const CatalogueFeaturedRow: React.FC<CatalogueFeaturedRowProps> = ({
  title,
  description = "Hand-picked by the Testkart team",
  gridClassName,
  children,
}) => {
  const headingId = useId();
  return (
    <section className={styles.row} aria-labelledby={headingId}>
      <div className={`${styles.head} ${sectionPeekHost}`}>
        <span className={styles.badge}>
          <Sparkles size={14} aria-hidden="true" />
          Featured
        </span>
        <h2 id={headingId} className={styles.title}>{title}</h2>
        <p className={styles.description}>{description}</p>
        {React.Children.count(children) >= PEEK_ROW_MIN && <LuckyDwarfSectionPeek spot="featured" />}
      </div>
      <div className={gridClassName ?? styles.grid}>{children}</div>
    </section>
  );
};