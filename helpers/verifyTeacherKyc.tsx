import { createHmac } from "node:crypto";
import { sql, type Selectable } from "kysely";
import { db } from "./db";
import type { TeacherBankDetails, TeacherKycCheckKind, TeacherKycChecks } from "./schema";
import {
  normaliseSecureIdName,
  verifyCashfreeBankAccount,
  verifyCashfreePan,
  type SecureIdCheckResult,
} from "./cashfreeSecureId";

type FingerprintValues = {
  holderName: string;
  panNumber: string;
  bankAccountNumber: string;
  bankIfscCode: string;
};

type VerificationInput = FingerprintValues & { teacherId: number };

export type KycCheckSummary = {
  outcome: Selectable<TeacherKycChecks>["outcome"];
  registeredName: string | null;
  nameMatchResult: string | null;
  nameMatchScore: number | null;
  providerStatusCode: string | null;
  checkedAt: Date;
};

export type TeacherKycCheckSummary = {
  pan: KycCheckSummary | null;
  bank: KycCheckSummary | null;
};

type CurrentDetails = Pick<
  Selectable<TeacherBankDetails>,
  "teacherId" | "bankAccountHolderName" | "panNumber" | "bankAccountNumber" | "bankIfscCode"
>;

const DAY_MS = 24 * 60 * 60 * 1000;
const REUSE_MS = 30 * DAY_MS;

export function kycFingerprint(kind: TeacherKycCheckKind, values: FingerprintValues): string {
  const key = process.env.JWT_SECRET;
  if (!key) throw new Error("JWT_SECRET is required for teacher KYC fingerprints.");

  const identity = kind === "pan"
    ? [kind, values.panNumber.trim().toUpperCase(), normaliseSecureIdName(values.holderName)]
    : [
        kind,
        values.bankAccountNumber.trim(),
        values.bankIfscCode.trim().toUpperCase(),
        normaliseSecureIdName(values.holderName),
      ];
  return createHmac("sha256", key).update(JSON.stringify(identity)).digest("hex");
}

type PreparedCheck =
  | { type: "cached"; result: SecureIdCheckResult }
  | { type: "limited" }
  | { type: "in_progress" }
  | { type: "started"; id: number };

function fromStoredRow(row: Selectable<TeacherKycChecks>): SecureIdCheckResult {
  if (row.outcome === "started") {
    throw new Error("A started KYC check cannot be used as a completed result.");
  }
  return {
    outcome: row.outcome,
    registeredName: row.registeredName,
    nameMatchResult: row.nameMatchResult,
    nameMatchScore: row.nameMatchScore == null ? null : Number(row.nameMatchScore),
    providerStatusCode: row.providerStatusCode,
    providerReferenceId: row.providerReferenceId,
  };
}

/**
 * The lock protects cache selection and the daily attempt budget. It is released
 * before calling Cashfree; the single-connection DB pool must never be held
 * during a network request.
 */
async function prepareCheck(
  teacherId: number,
  kind: TeacherKycCheckKind,
  fingerprint: string
): Promise<PreparedCheck> {
  return db.transaction().execute(async (trx) => {
    await sql`SELECT pg_advisory_xact_lock(hashtext('teacher_kyc'), ${teacherId}::int)`.execute(trx);

    const now = Date.now();
    const cached = await trx.selectFrom("teacherKycChecks")
      .selectAll()
      .where("teacherId", "=", teacherId)
      .where("kind", "=", kind)
      .where("inputFingerprint", "=", fingerprint)
      .where("completedAt", "is not", null)
      .where((eb) => eb.or([
        eb.and([
          eb("outcome", "in", ["passed", "needs_review"]),
          eb("createdAt", ">=", new Date(now - REUSE_MS)),
        ]),
        eb.and([
          eb("outcome", "=", "invalid"),
          eb("createdAt", ">=", new Date(now - DAY_MS)),
        ]),
      ]))
      .orderBy("createdAt", "desc")
      .orderBy("id", "desc")
      .executeTakeFirst();

    if (cached) return { type: "cached", result: fromStoredRow(cached) };

    // A concurrent submission of identical details must not start another billed call.
    const pending = await trx.selectFrom("teacherKycChecks")
      .select("id")
      .where("teacherId", "=", teacherId)
      .where("kind", "=", kind)
      .where("inputFingerprint", "=", fingerprint)
      .where("outcome", "=", "started")
      .where("createdAt", ">=", new Date(now - 45_000))
      .executeTakeFirst();
    if (pending) return { type: "in_progress" };

    const count = await trx.selectFrom("teacherKycChecks")
      .select(sql<number>`count(*)::int`.as("total"))
      .where("teacherId", "=", teacherId)
      .where("kind", "=", kind)
      .where("outcome", "!=", "unavailable")
      .where("createdAt", ">=", new Date(now - DAY_MS))
      .executeTakeFirstOrThrow();

    if (count.total >= 5) return { type: "limited" };

    const started = await trx.insertInto("teacherKycChecks")
      .values({
        teacherId,
        kind,
        inputFingerprint: fingerprint,
        outcome: "started",
        completedAt: null,
        registeredName: null,
        nameMatchResult: null,
        nameMatchScore: null,
        providerStatusCode: null,
        providerReferenceId: null,
      })
      .returning("id")
      .executeTakeFirstOrThrow();
    return { type: "started", id: started.id };
  });
}

type CheckExecution =
  | { type: "result"; result: SecureIdCheckResult }
  | { type: "limited" }
  | { type: "in_progress" };

async function executeCheck(
  teacherId: number,
  kind: TeacherKycCheckKind,
  values: FingerprintValues
): Promise<CheckExecution> {
  const prepared = await prepareCheck(teacherId, kind, kycFingerprint(kind, values));
  if (prepared.type === "limited" || prepared.type === "in_progress") return prepared;
  if (prepared.type === "cached") return { type: "result", result: prepared.result };

  const result = kind === "pan"
    ? await verifyCashfreePan(values.panNumber, values.holderName)
    : await verifyCashfreeBankAccount(
        values.bankAccountNumber,
        values.bankIfscCode,
        values.holderName
      );

  const saved = await db.updateTable("teacherKycChecks")
    .set({
      outcome: result.outcome,
      completedAt: new Date(),
      registeredName: result.registeredName,
      nameMatchResult: result.nameMatchResult,
      nameMatchScore: result.nameMatchScore,
      providerStatusCode: result.providerStatusCode,
      providerReferenceId: result.providerReferenceId,
    })
    .where("id", "=", prepared.id)
    .where("teacherId", "=", teacherId)
    .where("outcome", "=", "started")
    .returning("id")
    .executeTakeFirst();

  if (!saved) throw new Error("The teacher KYC check could not be recorded.");
  return { type: "result", result };
}

export async function verifyTeacherKyc(
  input: VerificationInput
): Promise<{
  result: "verified" | "invalid" | "manual_review" | "limited";
  message: string | null;
}> {
  try {
    const pan = await executeCheck(input.teacherId, "pan", input);
    if (pan.type === "limited") {
      return { result: "limited", message: "Too many verification attempts. Please try again after 24 hours." };
    }
    if (pan.type === "in_progress") return { result: "manual_review", message: null };
    if (pan.result.outcome === "invalid") {
      return { result: "invalid", message: "PAN not found. Please check the PAN number." };
    }

    const bank = await executeCheck(input.teacherId, "bank_account", input);
    if (bank.type === "limited") {
      return { result: "limited", message: "Too many verification attempts. Please try again after 24 hours." };
    }
    if (bank.type === "in_progress") return { result: "manual_review", message: null };
    if (bank.result.outcome === "invalid") {
      return {
        result: "invalid",
        message: "The bank account number or IFSC could not be verified. Please check both.",
      };
    }

    return pan.result.outcome === "passed" && bank.result.outcome === "passed"
      ? { result: "verified", message: null }
      : { result: "manual_review", message: null };
  } catch (error) {
    // Do not log exception messages: a driver or provider could include submitted values.
    console.error("[Teacher KYC] Could not record or complete checks", {
      teacherId: input.teacherId,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return { result: "manual_review", message: null };
  }
}

function summaryOf(row: Selectable<TeacherKycChecks>): KycCheckSummary {
  return {
    outcome: row.outcome,
    registeredName: row.registeredName,
    nameMatchResult: row.nameMatchResult,
    nameMatchScore: row.nameMatchScore == null ? null : Number(row.nameMatchScore),
    providerStatusCode: row.providerStatusCode,
    checkedAt: row.completedAt ?? row.createdAt,
  };
}

/** One query for the supplied details; only checks for their current values are shown. */
export async function getKycChecksForDetails(
  rows: readonly CurrentDetails[]
): Promise<Map<number, TeacherKycCheckSummary>> {
  const result = new Map<number, TeacherKycCheckSummary>();
  if (rows.length === 0) return result;

  const fingerprints = new Map<number, { pan: string | null; bank: string | null }>();
  for (const row of rows) {
    result.set(row.teacherId, { pan: null, bank: null });
    const holderName = row.bankAccountHolderName?.trim();
    fingerprints.set(row.teacherId, {
      pan: holderName && row.panNumber?.trim()
        ? kycFingerprint("pan", {
            holderName,
            panNumber: row.panNumber,
            bankAccountNumber: row.bankAccountNumber ?? "",
            bankIfscCode: row.bankIfscCode ?? "",
          })
        : null,
      bank: holderName && row.bankAccountNumber?.trim() && row.bankIfscCode?.trim()
        ? kycFingerprint("bank_account", {
            holderName,
            panNumber: row.panNumber ?? "",
            bankAccountNumber: row.bankAccountNumber,
            bankIfscCode: row.bankIfscCode,
          })
        : null,
    });
  }

  const checks = await db.selectFrom("teacherKycChecks")
    .selectAll()
    .where("teacherId", "in", [...result.keys()])
    .orderBy("createdAt", "desc")
    .orderBy("id", "desc")
    .execute();

  for (const check of checks) {
    const current = result.get(check.teacherId);
    const expected = fingerprints.get(check.teacherId);
    if (!current || !expected) continue;
    if (check.kind === "pan" && current.pan === null && check.inputFingerprint === expected.pan) {
      current.pan = summaryOf(check);
    } else if (
      check.kind === "bank_account" &&
      current.bank === null &&
      check.inputFingerprint === expected.bank
    ) {
      current.bank = summaryOf(check);
    }
  }

  return result;
}