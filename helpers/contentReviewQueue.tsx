import type { Kysely, Transaction } from "kysely";
import type { ContentType, ContentVisibility, DB } from "./schema";
import { assertTeacherCanFundPrizePool } from "./liveTestPrizeFunding";
import { CONTENT_NOUNS, OPEN_REVIEW_STATUSES, type ContentRejection } from "./contentReviewStatus";
import { withdrawClaimsForReviews } from "./teacherCampaign";
import { liveTestRegistrationDeadline } from "./liveTestRegistration";
import { unpublishBundlesContaining } from "./bundleDependencies";

type Executor = Kysely<DB> | Transaction<DB>;

/*
 * Public teacher content goes live only after an admin approves it. A teacher's
 * publish of a public item queues a pending contentReviews row; admin/content-reviews
 * approves it (publishApprovedContent) or rejects it with a note. Admin users
 * publish directly (publishesWithoutReview). An item already waiting for review stays in the queue: it
 * cannot be published around it. Bundles skip review: they publish at once, but only when
 * every item in them is already published. The admin preview page can also make
 * any item live, move it back to draft or reject it after it went live
 * (takeDownContent).
 *
 * A review that a teammate could not decide moves to senior_review. It is still
 * waiting, so the helpers below count both statuses as "in review".
 *
 * A teacher can take an item back out of review (clearOpenReviews), and deleting
 * or trashing an item clears its waiting review the same way, so the queue never
 * holds a review for content that is gone. A Creator Bonus claim made with that
 * review is withdrawn with it (helpers/teacherCampaign).
 *
 * Unlisted content (helpers/contentVisibility) skips review: it never reaches a
 * public listing, so publishing it puts it live at once for anyone with the
 * link (publishSkipsReview). A Creator or Exam Bonus is for public content
 * only, so an unlisted item never claims one. Review comes in when a live
 * unlisted item asks to go public: it stays live and unlisted while that
 * waits, and its approval sets it public.
 */

export const REVIEW_QUEUED_NOTE =
  "Our team will review it before students can see it. We will email you once it is approved or needs changes.";

export const alreadyInReviewMessage = (noun: string) =>
  `This ${noun} is already waiting for review. We will email you once it is approved or needs changes.`;

/** Thrown when a review's content no longer exists, so the review can be closed instead of approved. */
export class ContentGoneError extends Error {
  constructor(contentType: ContentType) {
    super(`This ${CONTENT_NOUNS[contentType]} no longer exists.`);
    this.name = "ContentGoneError";
  }
}

export const contentGoneMessage = (contentType: ContentType) =>
  `The teacher deleted this ${CONTENT_NOUNS[contentType]}, so it was removed from the review queue. No email was sent.`;

/** Whether a publish by this user goes live at once. Only admins skip review; verified teachers do not. */
export function publishesWithoutReview(role: string): boolean {
  return role === "admin";
}

/** Whether publishing an item with this visibility goes live at once: always for admins, and for anyone when it is unlisted. */
export function publishSkipsReview(role: string, visibility: ContentVisibility): boolean {
  return publishesWithoutReview(role) || visibility === "unlisted";
}

/** Queues content for admin review. Returns the new review's id, or null when it is already waiting. */
export async function queueContentReview(
  executor: Executor,
  input: { contentType: ContentType; contentId: number; teacherId: number }
): Promise<number | null> {
  if (await hasPendingReview(executor, input.contentType, input.contentId)) return null;
  const row = await executor
    .insertInto("contentReviews")
    .values({
      contentType: input.contentType,
      contentId: input.contentId,
      teacherId: input.teacherId,
    })
    // idx_content_reviews_unique_pending stops a second pending row; a racing submit gets null.
    .onConflict((oc) => oc.doNothing())
    .returning("id")
    .executeTakeFirst();
  return row?.id ?? null;
}

export async function hasPendingReview(
  executor: Executor,
  contentType: ContentType,
  contentId: number
): Promise<boolean> {
  const row = await executor
    .selectFrom("contentReviews")
    .select("id")
    .where("contentType", "=", contentType)
    .where("contentId", "=", contentId)
    .where("status", "in", [...OPEN_REVIEW_STATUSES])
    .executeTakeFirst();
  return Boolean(row);
}

/** Removes an item's waiting reviews (pending or senior approval). Returns how many were removed. */
export async function clearOpenReviews(
  executor: Executor,
  contentType: ContentType,
  contentId: number
): Promise<number> {
  const open = await executor
    .selectFrom("contentReviews")
    .select("id")
    .where("contentType", "=", contentType)
    .where("contentId", "=", contentId)
    .where("status", "in", [...OPEN_REVIEW_STATUSES])
    .execute();
  if (open.length === 0) return 0;
  const ids = open.map((r) => r.id);
  await withdrawClaimsForReviews(executor, ids, "The review was withdrawn or the item was deleted.");
  const result = await executor
    .deleteFrom("contentReviews")
    .where("id", "in", ids)
    .executeTakeFirst();
  return Number(result.numDeletedRows);
}

/** Ids among contentIds that have a pending review, for teacher list badges. */
export async function pendingReviewIds(
  executor: Executor,
  contentType: ContentType,
  contentIds: number[]
): Promise<Set<number>> {
  if (contentIds.length === 0) return new Set();
  const rows = await executor
    .selectFrom("contentReviews")
    .select("contentId")
    .where("contentType", "=", contentType)
    .where("contentId", "in", contentIds)
    .where("status", "in", [...OPEN_REVIEW_STATUSES])
    .execute();
  return new Set(rows.map((row) => row.contentId));
}

/**
 * Items among contentIds whose latest review was a rejection, with the admin's
 * note, for the teacher's "Rejected" state. A resubmission adds a newer pending
 * row, so it clears this until that review is decided.
 */
export async function rejectedReviews(
  executor: Executor,
  contentType: ContentType,
  contentIds: number[]
): Promise<Map<number, ContentRejection>> {
  const result = new Map<number, ContentRejection>();
  if (contentIds.length === 0) return result;
  const rows = await executor
    .selectFrom("contentReviews")
    .select(["contentId", "status", "adminNotes", "reviewedAt"])
    .where("contentType", "=", contentType)
    .where("contentId", "in", contentIds)
    .orderBy("id", "desc")
    .execute();
  const seen = new Set<number>();
  for (const row of rows) {
    if (seen.has(row.contentId)) continue;
    seen.add(row.contentId);
    if (row.status === "rejected") {
      result.set(row.contentId, { reason: row.adminNotes?.trim() || null, rejectedAt: row.reviewedAt });
    }
  }
  return result;
}

/**
 * Puts approved content live. Throws with a reason an admin can act on when it
 * can no longer go live (trashed, schedule passed, prize pool not covered), and
 * ContentGoneError when the item was deleted.
 */
export async function publishApprovedContent(
  trx: Transaction<DB>,
  contentType: ContentType,
  contentId: number,
  now: Date
): Promise<void> {
  const state = await loadContentState(trx, contentType, contentId);
  const publicRequest = state?.live === true && state.visibility === "unlisted";
  const visibility = publicRequest ? { visibility: "public" as const } : {};
  switch (contentType) {
    case "mock_test": {
      const test = await trx
        .selectFrom("mockTests")
        .select(["deletedAt"])
        .where("id", "=", contentId)
        .executeTakeFirst();
      if (!test) throw new ContentGoneError(contentType);
      if (test.deletedAt) throw new Error("The teacher moved this test series to the Trash.");
      await trx
        .updateTable("mockTests")
        .set({ isPublished: true, wasEverPublished: true, ...visibility, updatedAt: now })
        .where("id", "=", contentId)
        .execute();
      return;
    }

    case "course": {
      const result = await trx
        .updateTable("courses")
        .set({ status: "published", publishedAt: now, ...visibility, updatedAt: now })
        .where("id", "=", contentId)
        .executeTakeFirst();
      if (Number(result.numUpdatedRows) === 0) throw new ContentGoneError(contentType);
      return;
    }

    case "digital_product": {
      const result = await trx
        .updateTable("digitalProducts")
        .set({ status: "published", isPublished: true, publishedAt: now, ...visibility, updatedAt: now })
        .where("id", "=", contentId)
        .executeTakeFirst();
      if (Number(result.numUpdatedRows) === 0) throw new ContentGoneError(contentType);
      return;
    }

    case "course_bundle": {
      const result = await trx
        .updateTable("courseBundles")
        .set({ isPublished: true, publishedAt: now, ...visibility, updatedAt: now })
        .where("id", "=", contentId)
        .executeTakeFirst();
      if (Number(result.numUpdatedRows) === 0) throw new ContentGoneError(contentType);
      return;
    }

    case "live_test": {
      const liveTest = await trx
        .selectFrom("liveTests")
        .selectAll()
        .where("id", "=", contentId)
        .executeTakeFirst();
      if (!liveTest) throw new ContentGoneError(contentType);
      // An unlisted live test that is already running only changes visibility here.
      const alreadyLive = liveTest.isActive && liveTest.visibility === "unlisted";
      const registrationDeadline = liveTestRegistrationDeadline(liveTest);
      if (
        (!alreadyLive &&
          ((registrationDeadline && registrationDeadline <= now) ||
            (liveTest.startTime && liveTest.startTime <= now))) ||
        liveTest.endTime <= now
      ) {
        throw new Error(
          "This live test's registration deadline or start time has passed. Reject it so the teacher can reschedule."
        );
      }
      if (!alreadyLive) await assertTeacherCanFundPrizePool(trx, liveTest);
      // Only the live test is activated. Its shadow mockTests row must stay
      // unpublished, or it shows up as a separate mock test on the marketplace.
      await trx
        .updateTable("liveTests")
        .set({ isActive: true, ...visibility, updatedAt: now })
        .where("id", "=", contentId)
        .execute();
      if (publicRequest) {
        await trx.updateTable("mockTests").set({ visibility: "public", updatedAt: now }).where("id", "=", liveTest.mockTestId).execute();
      }
      return;
    }
  }
}

export type ContentState = {
  teacherId: number;
  title: string;
  live: boolean;
  endTime: Date | null;
  visibility: ContentVisibility;
};

/** Owner, title, visibility and whether the item is live (bought or opened from its link). */
export async function loadContentState(
  executor: Executor,
  contentType: ContentType,
  contentId: number
): Promise<ContentState | null> {
  switch (contentType) {
    case "mock_test": {
      const row = await executor
        .selectFrom("mockTests")
        .select(["teacherId", "title", "isPublished", "deletedAt", "visibility"])
        .where("id", "=", contentId)
        .executeTakeFirst();
      return row
        ? { teacherId: row.teacherId, title: row.title, live: row.isPublished && !row.deletedAt, endTime: null, visibility: row.visibility }
        : null;
    }
    case "course": {
      const row = await executor
        .selectFrom("courses")
        .select(["teacherId", "title", "status", "visibility"])
        .where("id", "=", contentId)
        .executeTakeFirst();
      return row
        ? { teacherId: row.teacherId, title: row.title, live: row.status === "published", endTime: null, visibility: row.visibility }
        : null;
    }
    case "digital_product": {
      const row = await executor
        .selectFrom("digitalProducts")
        .select(["teacherId", "title", "status", "visibility"])
        .where("id", "=", contentId)
        .executeTakeFirst();
      return row
        ? { teacherId: row.teacherId, title: row.title, live: row.status === "published", endTime: null, visibility: row.visibility }
        : null;
    }
    case "course_bundle": {
      const row = await executor
        .selectFrom("courseBundles")
        .select(["teacherId", "title", "isPublished", "visibility"])
        .where("id", "=", contentId)
        .executeTakeFirst();
      return row
        ? { teacherId: row.teacherId, title: row.title, live: row.isPublished, endTime: null, visibility: row.visibility }
        : null;
    }
    case "live_test": {
      const row = await executor
        .selectFrom("liveTests")
        .select(["teacherId", "title", "isActive", "endTime", "visibility"])
        .where("id", "=", contentId)
        .executeTakeFirst();
      return row
        ? { teacherId: row.teacherId, title: row.title, live: row.isActive, endTime: row.endTime, visibility: row.visibility }
        : null;
    }
  }
}

/**
 * Takes live content off the store the same way the teacher's own unpublish
 * does. Students who already bought it keep access; carts drop it; the
 * published bundles holding it go down with it.
 */
export async function takeDownContent(
  trx: Transaction<DB>,
  contentType: ContentType,
  contentId: number,
  now: Date
): Promise<void> {
  switch (contentType) {
    case "mock_test":
      await trx.updateTable("mockTests").set({ isPublished: false, updatedAt: now }).where("id", "=", contentId).execute();
      await trx.deleteFrom("cartItems").where("mockTestId", "=", contentId).execute();
      await unpublishBundlesContaining(trx, "test", [contentId], now);
      return;
    case "course":
      await trx.updateTable("courses").set({ status: "draft", updatedAt: now }).where("id", "=", contentId).execute();
      await trx.deleteFrom("cartItems").where("courseId", "=", contentId).execute();
      await unpublishBundlesContaining(trx, "course", [contentId], now);
      return;
    case "digital_product":
      await trx
        .updateTable("digitalProducts")
        .set({ status: "draft", isPublished: false, updatedAt: now })
        .where("id", "=", contentId)
        .execute();
      await trx.deleteFrom("cartItems").where("digitalProductId", "=", contentId).execute();
      await unpublishBundlesContaining(trx, "digital_product", [contentId], now);
      return;
    case "course_bundle":
      await trx
        .updateTable("courseBundles")
        .set({ isPublished: false, publishedAt: null, updatedAt: now })
        .where("id", "=", contentId)
        .execute();
      return;
    case "live_test":
      await trx.updateTable("liveTests").set({ isActive: false, updatedAt: now }).where("id", "=", contentId).execute();
      return;
  }
}
