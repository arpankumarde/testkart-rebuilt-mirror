import { createHash } from "crypto";
import { jwtVerify } from "jose";
import type { Kysely, Transaction } from "kysely";
import { db } from "./db";
import type { DB } from "./schema";
import type { LoginAccount, LoginIdentifier } from "./loginAccount";
import { queueWaplifyContactSync } from "./syncWaplifyContact";

/*
 * Student accounts imported from another platform (imported_account_claims) have neither their email nor
 * their mobile verified, so no sign-in route matches them. The first contact their owner proves claims the
 * account: an OTP sign-in with either one, on Testkart or on the teacher's store, which is where the claim
 * email leads. The 100 emails of 29-12-2026 carried a link to /claim-account instead.
 * The other contact stays unverified until it is confirmed in the profile. An account with a verified
 * contact is never claimable, however it got it (Google sign-in verifies the email too).
 */

export type ClaimMethod = "email_link" | "email_otp" | "mobile_otp";

type ClaimTarget = LoginIdentifier | { userId: number; email: string };
type Executor = Kysely<DB> | Transaction<DB>;

function claimableAccounts(executor: Executor, target: ClaimTarget) {
  let query = executor
    .selectFrom("importedAccountClaims as claim")
    .innerJoin("students as student", "student.id", "claim.userId")
    .where("claim.claimedAt", "is", null)
    .where("student.emailVerified", "=", false)
    .where("student.mobileVerified", "=", false);
  if ("userId" in target) query = query.where("student.id", "=", target.userId);
  return "email" in target
    ? query.where("student.email", "=", target.email)
    : query.where("student.mobileNumber", "=", target.mobileNumber);
}

/** Marks the proven contact verified and returns the account, or null when nothing is claimable for it. */
export async function claimImportedAccount(
  target: ClaimTarget,
  method: ClaimMethod,
  executor: Kysely<DB> = db
): Promise<LoginAccount | null> {
  const account = await executor.transaction().execute(async (trx) => {
    const found = await claimableAccounts(trx, target)
      .select("student.id")
      .orderBy("student.id", "asc")
      .limit(1)
      .forUpdate()
      .executeTakeFirst();
    if (!found) return null;

    const now = new Date();
    const row = await trx
      .updateTable("students")
      .set(method === "mobile_otp" ? { mobileVerified: true, updatedAt: now } : { emailVerified: true, updatedAt: now })
      .where("id", "=", found.id)
      .returning(["id", "email", "displayName", "avatarUrl", "mobileNumber", "mobileVerified"])
      .executeTakeFirstOrThrow();
    await trx
      .updateTable("importedAccountClaims")
      .set({ claimedAt: now, claimedVia: method })
      .where("userId", "=", found.id)
      .execute();
    return { ...row, role: "student" as const };
  });

  if (account) {
    console.log(`Imported account ${account.id} claimed by ${method}`);
    if (method === "mobile_otp") await queueWaplifyContactSync(account.id);
  }
  return account;
}

/* -------------------------------------------------------------- claim link --- */

const CLAIM_PURPOSE = "imported_account_claim";
const secret = () => new TextEncoder().encode(process.env.JWT_SECRET);

const emailFingerprint = (email: string) => createHash("sha256").update(email).digest("base64url").slice(0, 22);

/**
 * The unclaimed account a link was made for. Null once it is claimed, expired or its email has changed.
 * No new links are made; the last ones expire on 28-01-2027, after which /claim-account can go.
 */
export async function readClaimLink(token: string, executor: Executor = db) {
  let payload;
  try {
    ({ payload } = await jwtVerify(token, secret()));
  } catch {
    return null;
  }
  if (payload.purpose !== CLAIM_PURPOSE || typeof payload.uid !== "number") return null;
  const student = await executor
    .selectFrom("students")
    .select(["id", "email", "displayName", "mobileNumber"])
    .where("id", "=", payload.uid)
    .executeTakeFirst();
  if (!student?.email || emailFingerprint(student.email) !== payload.contact) return null;
  const claimable = await claimableAccounts(executor, { userId: student.id, email: student.email })
    .select("student.id")
    .executeTakeFirst();
  return claimable ? { ...student, email: student.email } : null;
}

export const CLAIM_LINK_UNUSABLE =
  "This link has expired or the account is already claimed. Sign in with an OTP on the same email or mobile number.";