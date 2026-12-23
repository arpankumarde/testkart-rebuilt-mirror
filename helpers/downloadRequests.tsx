import type { Kysely, Transaction } from "kysely";
import type { DB } from "./schema";

export type DownloadRequestStatus = "pending" | "approved" | "declined";

/** The student's download request for each of these notes, keyed by product id. */
export async function loadDownloadRequestStatuses(
  executor: Kysely<DB>,
  studentId: number,
  productIds: number[]
): Promise<Map<number, DownloadRequestStatus>> {
  if (productIds.length === 0) return new Map();
  const rows = await executor
    .selectFrom("digitalProductDownloadRequests")
    .select(["productId", "status"])
    .where("studentId", "=", studentId)
    .where("productId", "in", productIds)
    .execute();
  return new Map(rows.map((row) => [row.productId, row.status as DownloadRequestStatus]));
}

/** "first": nobody else is waiting on this note, so the teacher is told. "joined": the teacher already knows. */
export type SavedDownloadRequest = "already-on" | "already-asked" | "first" | "joined";

/** Saves a buyer's request. The lock makes students asking at the same moment take turns, so only one is "first". */
export async function saveDownloadRequest(
  trx: Transaction<DB>,
  args: { studentId: number; productId: number; message: string | null }
): Promise<SavedDownloadRequest> {
  const { studentId, productId, message } = args;
  const note = await trx
    .selectFrom("digitalProducts")
    .select("allowDownload")
    .where("id", "=", productId)
    .forNoKeyUpdate()
    .executeTakeFirstOrThrow();
  if (note.allowDownload) return "already-on";

  const own = (await loadDownloadRequestStatuses(trx, studentId, [productId])).get(productId);
  if (own === "pending") return "already-asked";

  const waiting = await trx
    .selectFrom("digitalProductDownloadRequests")
    .select("id")
    .where("productId", "=", productId)
    .where("status", "=", "pending")
    .limit(1)
    .executeTakeFirst();

  await trx
    .insertInto("digitalProductDownloadRequests")
    .values({ studentId, productId, message })
    .onConflict((oc) =>
      oc
        .columns(["studentId", "productId"])
        .doUpdateSet({ status: "pending", message, createdAt: new Date(), decidedAt: null })
    )
    .execute();
  return waiting ? "joined" : "first";
}

/**
 * Approving a request turns downloads on for the whole note (digital_products.allow_download),
 * so the note's own flag is the only thing that decides whether a buyer may download.
 */
export const canBuyerDownload = (noteAllowsDownload: boolean): boolean => noteAllowsDownload;