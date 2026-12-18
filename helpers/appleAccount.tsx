import { sql } from "kysely";
import { db } from "./db";
import { encryptAppleRefreshToken, type AppleIdentity } from "./appleAuth";
import { findLoginAccountById, type LoginAccount } from "./loginAccount";

const PROVIDER = "apple";

/** The account an Apple ID opens. Matched on Apple's user id, since the email may be hidden or change. */
export async function findAppleAccount(appleUserId: string): Promise<LoginAccount | null> {
  const row = await db
    .selectFrom("oauthAccounts")
    .select("userId")
    .where("provider", "=", PROVIDER)
    .where("providerUserId", "=", appleUserId)
    .executeTakeFirst();
  return row ? findLoginAccountById(row.userId) : null;
}

/** Points the Apple ID at an account. Never touches the account's own email. */
export async function saveAppleIdentity(userId: number, identity: AppleIdentity): Promise<void> {
  const now = new Date();
  const refreshToken = identity.refreshToken
    ? { refreshTokenEncrypted: await encryptAppleRefreshToken(identity.refreshToken) }
    : {};
  // Apple can leave the email out of a later sign-in; keep the one already stored.
  const email = identity.email ? { providerEmail: identity.email } : {};
  await db
    .insertInto("oauthAccounts")
    .values({
      userId,
      provider: PROVIDER,
      providerUserId: identity.appleUserId,
      providerEmail: identity.email ?? "",
      createdAt: now,
      updatedAt: now,
      ...refreshToken,
    })
    .onConflict((oc) =>
      oc.columns(["provider", "providerUserId"]).doUpdateSet({ userId, updatedAt: now, ...email, ...refreshToken })
    )
    .execute();
}

export async function hasAppleIdentity(userId: number): Promise<boolean> {
  const row = await db
    .selectFrom("oauthAccounts")
    .select("id")
    .where("userId", "=", userId)
    .where("provider", "=", PROVIDER)
    .executeTakeFirst();
  return row !== undefined;
}

/** True for a student account with no orders, enrolments, attempts, bookings or money on it. */
export async function isEmptyStudentAccount(userId: number): Promise<boolean> {
  const result = await sql<{ empty: boolean }>`
    select exists (select 1 from students where id = ${userId}) and not (
      exists (select 1 from orders where user_id = ${userId})
      or exists (select 1 from course_enrollments where student_id = ${userId})
      or exists (select 1 from mock_test_enrollments where student_id = ${userId})
      or exists (select 1 from live_test_enrollments where student_id = ${userId})
      or exists (select 1 from bundle_enrollments where student_id = ${userId})
      or exists (select 1 from digital_product_purchases where student_id = ${userId})
      or exists (select 1 from test_attempts where student_id = ${userId})
      or exists (select 1 from mentorship_bookings where student_id = ${userId})
      or exists (select 1 from live_course_enrollments where student_id = ${userId})
      or exists (select 1 from group_lesson_enrollments where student_id = ${userId})
      or exists (select 1 from live_packages where student_id = ${userId})
      or exists (select 1 from live_class_credits where student_id = ${userId})
      or exists (select 1 from student_wallet_transactions where student_id = ${userId})
      or exists (select 1 from student_withdrawals where student_id = ${userId})
      or exists (select 1 from tcoin_grants where user_id = ${userId})
      or exists (select 1 from teacher_sponsored_enrollments where student_id = ${userId})
      or exists (select 1 from certificates where student_id = ${userId})
      or exists (select 1 from affiliate_links where student_id = ${userId})
    ) as empty
  `.execute(db);
  return result.rows[0]?.empty === true;
}

export type AppleLinkResult = "linked" | "different_apple_id" | "in_use";

/**
 * Connects an Apple ID to a signed-in student. An Apple ID that already opens an empty account (made by
 * signing in with Apple and a hidden email) moves over; one that opens an account in use is refused.
 */
export async function connectAppleIdentity(userId: number, identity: AppleIdentity): Promise<AppleLinkResult> {
  const current = await findAppleAccount(identity.appleUserId);
  if (current && current.id !== userId && !(await isEmptyStudentAccount(current.id))) return "in_use";
  if (current?.id !== userId && (await hasAppleIdentity(userId))) return "different_apple_id";
  await saveAppleIdentity(userId, identity);
  if (current && current.id !== userId) {
    console.log(`Apple ID moved from empty account ${current.id} to account ${userId}`);
  }
  return "linked";
}
