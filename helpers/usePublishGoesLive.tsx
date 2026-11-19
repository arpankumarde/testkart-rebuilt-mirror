import type { ContentType, ContentVisibility } from "./schema";
import { useContentVisibilityStatus } from "./useContentVisibilityStatus";
import { usePublishesWithoutReview } from "./usePublishesWithoutReview";

/**
 * True when publishing this item puts it live at once instead of sending it for
 * review: always for admins, and for every teacher when the item is unlisted
 * (publishSkipsReview in helpers/contentReviewQueue). Drives publish copy only;
 * the server decides. Pass `visibility` when the caller already has it (a list
 * row, or a create form before the item exists); otherwise it is read from the
 * item's visibility status, which refreshes when the visibility panel saves.
 */
export const usePublishGoesLive = (
  contentType: ContentType,
  contentId: number | null | undefined,
  visibility?: ContentVisibility
): boolean => {
  const admin = usePublishesWithoutReview();
  const { data } = useContentVisibilityStatus(contentType, contentId, !admin && visibility === undefined);
  return admin || (visibility ?? data?.visibility) === "unlisted";
};