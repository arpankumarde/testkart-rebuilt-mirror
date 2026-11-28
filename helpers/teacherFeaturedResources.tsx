import type { Kysely, Transaction } from "kysely";
import { db } from "./db";
import type { DB } from "./schema";
import { FEATURED_KINDS, type FeaturedKind, type FeaturedResourceRef } from "./teacherFeaturedShared";

type Executor = Kysely<DB> | Transaction<DB>;

const isKind = (value: string): value is FeaturedKind => (FEATURED_KINDS as readonly string[]).includes(value);

/** The teacher's saved picks in display order. Empty means the automatic mix. */
export async function loadFeaturedResources(teacherId: number, executor: Executor = db): Promise<FeaturedResourceRef[]> {
  const rows = await executor
    .selectFrom("teacherFeaturedResources")
    .select(["kind", "itemId"])
    .where("teacherId", "=", teacherId)
    .orderBy("position", "asc")
    .orderBy("id", "asc")
    .execute();
  return rows.flatMap((row) => (isKind(row.kind) ? [{ kind: row.kind, id: row.itemId }] : []));
}

/** Replaces the picks. Callers validate the list first. */
export async function replaceFeaturedResources(
  trx: Transaction<DB>,
  teacherId: number,
  items: FeaturedResourceRef[]
): Promise<void> {
  await trx.deleteFrom("teacherFeaturedResources").where("teacherId", "=", teacherId).execute();
  if (items.length === 0) return;
  await trx
    .insertInto("teacherFeaturedResources")
    .values(items.map((item, position) => ({ teacherId, kind: item.kind, itemId: item.id, position })))
    .execute();
}