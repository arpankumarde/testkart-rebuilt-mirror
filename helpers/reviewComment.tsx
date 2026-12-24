const COMMENT_REQUIRED_MAX_RATING = 3;

/** False for blank text and for the "N/A" that older mobile app versions send when the comment is left empty. */
export const hasReviewComment = (comment: string | null | undefined): boolean => {
  const text = comment?.trim() ?? "";
  return text !== "" && text.toUpperCase() !== "N/A";
};

/** Review forms ask for a comment with any rating of 3 stars or below. Enforced in the forms only, not by the endpoints. */
export const isReviewCommentRequired = (rating: number): boolean =>
  rating >= 1 && rating <= COMMENT_REQUIRED_MAX_RATING;

export const isReviewCommentMissing = (rating: number, comment: string): boolean =>
  isReviewCommentRequired(rating) && !hasReviewComment(comment);