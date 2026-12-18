import { randomUUID } from "crypto";
import { db } from "./db";
import type { UploaderSession } from "./getUploaderSession";
import { r2ObjectExists } from "./r2Client";
import { storeFileKey } from "./storePosts";

const NUMBERED_NAMES = 10;

/**
 * Reserves the key for a file a teacher uploads for their website: store/<store name>/<file name>. The
 * store comes from the session, so a teacher can only add to their own folder, and a key that is already
 * used is never handed out again. Images get a code in the name because browsers keep old copies.
 */
export async function claimStoreFileKey(session: UploaderSession, fileName: string, extension: string): Promise<string> {
  if (session.kind !== "user" || session.user.role !== "teacher") throw new Error("Only teachers can upload files for a website.");
  const ownerUserId = session.ownerUserId;
  const store = await db.selectFrom("stores").select("handle").where("teacherId", "=", ownerUserId).executeTakeFirst();
  if (!store) throw new Error("Create your website first.");

  for (let n = 1; n <= NUMBERED_NAMES + 3; n++) {
    const numbered = extension === "pdf" && n <= NUMBERED_NAMES;
    const suffix = numbered ? (n === 1 ? "" : String(n)) : randomUUID().slice(0, 6);
    const key = storeFileKey(store.handle, fileName, suffix, extension);
    if (await r2ObjectExists(key)) continue;
    const claimed = await db
      .insertInto("uploadedFiles")
      .values({ key, ownerUserId })
      .onConflict((oc) => oc.column("key").doNothing())
      .returning("key")
      .executeTakeFirst();
    if (claimed) return key;
  }
  throw new Error("Rename the file and try again.");
}