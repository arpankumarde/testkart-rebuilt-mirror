import React from "react";
import { Link } from "react-router-dom";
import { CalendarClock } from "lucide-react";
import { formatAccessDate, isAccessActive } from "../helpers/accessPlans";
import styles from "./AccessEndsNote.module.css";

interface AccessEndsNoteProps {
  /** null = no expiry, and nothing is shown. */
  expiresAt: Date | string | null;
  /** The item's public page, where the student can buy another period. */
  renewTo: string;
  className?: string;
}

/** On a library card: when time-limited access ends, or that it has ended. */
export const AccessEndsNote: React.FC<AccessEndsNoteProps> = ({ expiresAt, renewTo, className }) => {
  if (expiresAt === null) return null;
  const active = isAccessActive(expiresAt);

  return (
    <p className={`${styles.note} ${active ? "" : styles.ended} ${className ?? ""}`}>
      <CalendarClock size={14} aria-hidden="true" />
      <span>{active ? `Access until ${formatAccessDate(expiresAt)}` : `Access ended on ${formatAccessDate(expiresAt)}`}</span>
      {!active && (
        <Link to={renewTo} className={styles.renew}>
          Renew
        </Link>
      )}
    </p>
  );
};
