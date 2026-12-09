import type { Kysely } from "kysely";
import { db } from "./db";
import type { DB } from "./schema";
import { allAccounts } from "./allAccounts";
import { accountBlockedMessage, getAccountStatus } from "./accountStatus";

/**
 * The sign-in refusal for a suspended or banned account, or null when the account may sign in.
 * Login endpoints call this before creating a session; getServerUserSession checks the same
 * columns on every request, so a session that slips through still gets refused.
 *
 * A suspension whose end date has passed is cleared here, the first time the user signs in
 * again, so is_active (which teacher search and the homepage filter on) is true again.
 */
export async function getAccountBlockMessage(
  userId: number,
  executor: Kysely<DB> = db
): Promise<string | null> {
  const row = await executor
    .selectFrom(allAccounts(executor).as("account"))
    .select(["isActive", "suspensionKind", "suspendedUntil"])
    .where("id", "=", userId)
    .executeTakeFirst();
  if (!row) return null;
  if (getAccountStatus(row) === "active") {
    if (!row.isActive) await clearEndedSuspension(userId, executor);
    return null;
  }
  return accountBlockedMessage(row);
}

/**
 * For the OTP sends: the refusal when every account holding an email or mobile number is suspended or
 * banned, so no code is sent to an account that cannot sign in. Null when any of them may sign in.
 */
export async function getBlockMessageForAll(userIds: number[]): Promise<string | null> {
  if (userIds.length === 0) return null;
  let firstMessage: string | null = null;
  for (const id of userIds) {
    const message = await getAccountBlockMessage(id);
    if (!message) return null;
    firstMessage ??= message;
  }
  return firstMessage;
}

async function clearEndedSuspension(userId: number, executor: Kysely<DB>) {
  const now = new Date();
  const reactivate = {
    isActive: true,
    suspensionKind: null,
    suspendedUntil: null,
    suspensionReason: null,
    suspendedAt: null,
    suspendedBy: null,
    updatedAt: now,
  };
  // The account is in students or teachers (ids are unique across both); the trigger copies it to users.
  const clearedStudent = await executor
    .updateTable("students")
    .set(reactivate)
    .where("id", "=", userId)
    .where("isActive", "=", false)
    .where("suspensionKind", "=", "suspended")
    .where("suspendedUntil", "<=", now)
    .executeTakeFirst();
  const clearedTeacher = await executor
    .updateTable("teachers")
    .set(reactivate)
    .where("id", "=", userId)
    .where("isActive", "=", false)
    .where("suspensionKind", "=", "suspended")
    .where("suspendedUntil", "<=", now)
    .executeTakeFirst();
  if (Number(clearedStudent.numUpdatedRows) + Number(clearedTeacher.numUpdatedRows) > 0) {
    await executor
      .insertInto("userAccountActions")
      .values({ userId, action: "reactivated", reason: "Suspension period ended", adminName: "Automatic" })
      .execute();
  }
}