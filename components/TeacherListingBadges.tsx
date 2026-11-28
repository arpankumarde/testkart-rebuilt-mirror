import React from "react";
import { UnlistedBadge } from "./UnlistedBadge";
import type { ContentVisibility } from "../helpers/schema";
import styles from "./TeacherListingBadges.module.css";

interface TeacherListingBadgesProps {
  visibility: ContentVisibility;
  live: boolean;
  inReview: boolean;
  rejected: boolean;
  className?: string;
}

/* Listing markers under a teacher item's title: Unlisted when the teacher chose it. */
export const TeacherListingBadges: React.FC<TeacherListingBadgesProps> = ({
  visibility,
  live,
  inReview,
  rejected,
  className,
}) => {
  if (visibility !== "unlisted") return null;

  return (
    <span className={`${styles.group} ${className ?? ""}`}>
      <UnlistedBadge live={live} inReview={inReview} rejected={rejected} />
    </span>
  );
};