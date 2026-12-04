import type { Kysely } from "kysely";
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

/**
 * Approving a request turns downloads on for the whole note (digital_products.allow_download),
 * so the note's own flag is the only thing that decides whether a buyer may download.
 */
export const canBuyerDownload = (noteAllowsDownload: boolean): boolean => noteAllowsDownload;