import { sql, type Kysely, type Transaction } from "kysely";
import type { DB } from "./schema";

type Executor = Kysely<DB> | Transaction<DB>;

export type BankSourceScope =
  | { mockTestId: number }
  | { testItemId: number }
  | { testQuestionId: number }
  | { testQuestionIds: number[] };

function scopeSql(scope: BankSourceScope) {
  if ("testQuestionIds" in scope) {
    return {
      column: "sourceTestQuestionId" as const,
      id: scope.testQuestionIds,
      bankMatch: sql`qb.source_test_question_id in (${sql.join(scope.testQuestionIds)})`,
      copyOutside: sql`tq.id not in (${sql.join(scope.testQuestionIds)})`,
    };
  }
  if ("mockTestId" in scope) {
    return {
      column: "sourceMockTestId" as const,
      id: scope.mockTestId,
      bankMatch: sql`qb.source_mock_test_id = ${scope.mockTestId}`,
      copyOutside: sql`mti.package_id <> ${scope.mockTestId}`,
    };
  }
  if ("testItemId" in scope) {
    return {
      column: "sourceTestItemId" as const,
      id: scope.testItemId,
      bankMatch: sql`qb.source_test_item_id = ${scope.testItemId}`,
      copyOutside: sql`tis.test_item_id <> ${scope.testItemId}`,
    };
  }
  return {
    column: "sourceTestQuestionId" as const,
    id: scope.testQuestionId,
    bankMatch: sql`qb.source_test_question_id = ${scope.testQuestionId}`,
    copyOutside: sql`tq.id <> ${scope.testQuestionId}`,
  };
}

// Removes the bank questions written in a series, test or question that is being
// deleted. A bank question that was imported into another test stays in the bank
// and takes that copy as its new source, so the copy can still be imported elsewhere.
// Pass the transaction when called inside one: the pool has one connection.
export async function releaseBankRowsFromSource(
  executor: Executor,
  scope: BankSourceScope
): Promise<{ moved: number; deleted: number }> {
  if ("testQuestionIds" in scope && scope.testQuestionIds.length === 0) return { moved: 0, deleted: 0 };
  const { column, id, bankMatch, copyOutside } = scopeSql(scope);

  const moved = await sql`
    UPDATE question_bank qb
    SET source_test_question_id = c.tq_id,
        source_test_item_id = c.item_id,
        source_mock_test_id = c.series_id,
        updated_at = now()
    FROM (
      SELECT DISTINCT ON (tq.source_bank_question_id)
        tq.source_bank_question_id AS bank_id,
        tq.id AS tq_id,
        tis.test_item_id AS item_id,
        mti.package_id AS series_id
      FROM test_questions tq
      JOIN test_item_subjects tis ON tq.subject_id = tis.id
      JOIN mock_test_items mti ON mti.id = tis.test_item_id
      JOIN mock_tests mt ON mt.id = mti.package_id
      WHERE tq.source_bank_question_id IS NOT NULL
        AND ${copyOutside}
        AND NOT EXISTS (
          SELECT 1 FROM question_bank x WHERE x.source_test_question_id = tq.id
        )
      ORDER BY tq.source_bank_question_id,
        (mti.deleted_at IS NOT NULL OR mt.deleted_at IS NOT NULL),
        tq.id
    ) c
    WHERE qb.id = c.bank_id AND ${bankMatch}
  `.execute(executor);

  const deletion = executor.deleteFrom("questionBank");
  const deleted = await (Array.isArray(id) ? deletion.where(column, "in", id) : deletion.where(column, "=", id)).executeTakeFirst();

  return {
    moved: Number(moved.numAffectedRows ?? 0),
    deleted: Number(deleted.numDeletedRows ?? 0),
  };
}
