import { cancelQueuedTask, queueTask } from "@floot/queueTask";
import { sql } from "kysely";
import { db } from "./db";
import { refreshStoreAddresses } from "./teachAppRequest";

/*
 * Scheduled website posts. A post waits with published = false and publish_at set, so nothing that reads
 * published posts can show it early. One timer, set to the earliest publish_at, serves every store.
 */

const KEY = "store-posts";
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Puts due posts live, of one store or of all, and returns how many. */
export async function publishDueStorePosts(storeId?: number): Promise<number> {
  const now = new Date();
  let query = db
    .updateTable("storePosts")
    .set({ published: true, publishedAt: sql<Date>`coalesce(published_at, publish_at)`, publishAt: null, updatedAt: now })
    .where("published", "=", false)
    .where("publishAt", "<=", now);
  if (storeId !== undefined) query = query.where("storeId", "=", storeId);
  const live = await query.returning("storeId").execute();
  for (const id of new Set(live.map((post) => post.storeId))) await refreshStoreAddresses({ storeId: id, parts: ["posts"] });
  return live.length;
}

/** Sets the timer to the next scheduled post, or clears it. Call after anything that changes a publish_at. */
export async function armStorePostTimer(): Promise<void> {
  try {
    const next = await db
      .selectFrom("storePosts")
      .select("publishAt")
      .where("published", "=", false)
      .where("publishAt", "is not", null)
      .orderBy("publishAt")
      .limit(1)
      .executeTakeFirst();
    if (!next?.publishAt) {
      await cancelQueuedTask({ key: KEY });
      return;
    }
    // A timer takes one minute to seven days; a later post is reached by waking up on the way.
    const at = Math.min(Math.max(next.publishAt.getTime(), Date.now() + 65_000), Date.now() + 7 * DAY - MINUTE);
    await queueTask("publishDuePosts", {}, { delayUntil: new Date(at), key: KEY, retries: 2, onError: "publishDuePostsFailed" });
  } catch (error) {
    // Opening Posts in the dashboard publishes whatever is due, so a lost timer only delays a post.
    console.error("Could not set the timer for scheduled website posts:", error);
  }
}
