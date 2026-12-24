import React from "react";
import { isReviewCommentRequired } from "../helpers/reviewComment";
import styles from "./ReviewCommentHint.module.css";

interface ReviewCommentHintProps {
  rating: number;
  className?: string;
}

export const ReviewCommentHint: React.FC<ReviewCommentHintProps> = ({ rating, className }) =>
  isReviewCommentRequired(rating) ? (
    <p className={`${styles.hint} ${className ?? ""}`} role="status">
      A comment is required for ratings of 3 stars or below.
    </p>
  ) : null;