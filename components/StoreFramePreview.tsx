import React from "react";
import { isLinkShown, type ArrangedColumn, type ArrangedLink } from "../helpers/storeAppearance";
import styles from "./StoreFramePreview.module.css";

const shown = (links: ArrangedLink[]) => links.filter((link) => isLinkShown(link) && link.label.trim());

/** The top of the website with this menu. */
export const StoreHeaderPreview = ({ name, links }: { name: string; links: ArrangedLink[] }) => (
  <div className={styles.header}>
    <span className={styles.brand}>{name}</span>
    <ul className={styles.nav} aria-label="Menu preview">
      {shown(links).map((link) => (
        <li key={link.id}>{link.label}</li>
      ))}
    </ul>
    <span className={styles.signIn} aria-hidden="true">
      Sign in
    </span>
  </div>
);

/** The bottom of the website with these columns. */
export const StoreFooterPreview = ({
  name,
  columns,
  showTagline,
  showSocials,
}: {
  name: string;
  columns: ArrangedColumn[];
  showTagline: boolean;
  showSocials: boolean;
}) => (
  <div className={styles.footer}>
    <div className={styles.about}>
      <span className={styles.brand}>{name}</span>
      {showTagline && <span>Your tagline</span>}
      {showSocials && <span>Your social links</span>}
    </div>
    {columns
      .filter((column) => !column.hidden && shown(column.items).length > 0)
      .map((column) => (
        <div key={column.id} className={styles.column}>
          <span className={styles.columnTitle}>{column.title}</span>
          <ul aria-label={`${column.title} preview`}>
            {shown(column.items).map((link) => (
              <li key={link.id}>{link.label}</li>
            ))}
          </ul>
        </div>
      ))}
  </div>
);