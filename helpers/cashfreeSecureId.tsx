import { fixedIpFetch, FixedIpError } from "@floot/egress";
import { z } from "zod";
import { CASHFREE_ClIENT_ID } from "./_publicConfigs";

const BASE_URL = "https://api.cashfree.com/verification";

export type SecureIdCheckResult = {
  outcome: "passed" | "invalid" | "needs_review" | "unavailable";
  registeredName: string | null;
  nameMatchResult: string | null;
  nameMatchScore: number | null;
  providerStatusCode: string | null;
  providerReferenceId: string | null;
};

const referenceSchema = z.union([z.string(), z.number()]).nullish();
const scoreSchema = z.union([z.string(), z.number()]).nullish();

const panResponseSchema = z.object({
  reference_id: referenceSchema,
  registered_name: z.string().nullish(),
  name_pan_card: z.string().nullish(),
  valid: z.boolean().nullish(),
  name_match_score: scoreSchema,
  name_match_result: z.string().nullish(),
  pan_status: z.string().nullish(),
}).passthrough();

const bankResponseSchema = z.object({
  reference_id: referenceSchema,
  name_at_bank: z.string().nullish(),
  name_match_score: scoreSchema,
  name_match_result: z.string().nullish(),
  account_status: z.string().nullish(),
  account_status_code: z.string().nullish(),
}).passthrough();

const errorResponseSchema = z.object({
  code: z.string().nullish(),
}).passthrough();

function unavailable(providerStatusCode: string): SecureIdCheckResult {
  return {
    outcome: "unavailable",
    registeredName: null,
    nameMatchResult: null,
    nameMatchScore: null,
    providerStatusCode,
    providerReferenceId: null,
  };
}

/** Keep provider codes short and code-shaped; never echo an arbitrary response body. */
function safeCode(value: string | null | undefined): string | null {
  const code = value?.trim().toUpperCase();
  return code && /^[A-Z][A-Z0-9_]{0,63}$/.test(code) ? code : null;
}

function responseCode(body: unknown): string | null {
  const parsed = errorResponseSchema.safeParse(body);
  return parsed.success ? safeCode(parsed.data.code) : null;
}

function score(value: string | number | null | undefined): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function reference(value: string | number | null | undefined): string | null {
  return value == null ? null : String(value);
}

function normalisedWords(name: string): string {
  return name
    .toUpperCase()
    .split(/\s+/)
    .map((word) => word.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean)
    .sort()
    .join(" ");
}

/** Shared with the fingerprint helper so a change of word order is not a new identity. */
export function normaliseSecureIdName(name: string): string {
  return normalisedWords(name);
}

function namesMatch(
  suppliedName: string,
  registeredName: string | null,
  matchResult: string | null
): boolean {
  if (!registeredName?.trim()) return false;
  const result = safeCode(matchResult);
  if (result) {
    return result === "DIRECT_MATCH" || result === "GOOD_PARTIAL_MATCH";
  }
  const supplied = normalisedWords(suppliedName);
  return supplied !== "" && supplied === normalisedWords(registeredName);
}

function cleanName(name: string, kind: "pan" | "bank"): string {
  const allowed = kind === "pan"
    ? /[^\p{L}\s.]/gu
    : /[^\p{L}\p{N}\s.\-/&]/gu;
  return name.replace(allowed, "").replace(/\s+/g, " ").trim().slice(0, 100).trim();
}

/** Pure mapping: an HTTP error cannot become a successful PAN verification. */
export function mapPanVerificationResponse(
  body: unknown,
  suppliedName: string,
  httpStatus = 200
): SecureIdCheckResult {
  if (httpStatus < 200 || httpStatus >= 300) {
    return unavailable(responseCode(body) ?? `HTTP_${httpStatus}`);
  }

  const parsed = panResponseSchema.safeParse(body);
  if (!parsed.success) return unavailable("INVALID_RESPONSE");

  const value = parsed.data;
  const registeredName = value.registered_name?.trim() || value.name_pan_card?.trim() || null;
  const panStatus = safeCode(value.pan_status);
  const common = {
    registeredName,
    nameMatchResult: safeCode(value.name_match_result),
    nameMatchScore: score(value.name_match_score),
    providerReferenceId: reference(value.reference_id),
  };

  if (typeof value.valid !== "boolean") {
    return { ...common, outcome: "unavailable", providerStatusCode: panStatus ?? "MISSING_VALID_FIELD" };
  }
  if (!value.valid) {
    return { ...common, outcome: "invalid", providerStatusCode: panStatus ?? "INVALID" };
  }

  const statusAllowsPass = panStatus == null || panStatus === "VALID" || panStatus === "E";
  return {
    ...common,
    outcome: statusAllowsPass && namesMatch(suppliedName, registeredName, value.name_match_result ?? null)
      ? "passed"
      : "needs_review",
    providerStatusCode: panStatus,
  };
}

const invalidBankCodes = new Set([
  "INVALID_ACCOUNT_FAIL",
  "INVALID_IFSC_FAIL",
  "ACCOUNT_BLOCKED",
]);
const reviewBankCodes = new Set(["FRAUD_ACCOUNT", "NRE_ACCOUNT_FAIL"]);

/** Pure mapping for both sync responses and Cashfree's HTTP error bodies. */
export function mapBankVerificationResponse(
  body: unknown,
  suppliedName: string,
  httpStatus = 200
): SecureIdCheckResult {
  if (httpStatus < 200 || httpStatus >= 300) {
    const code = responseCode(body);
    const providerStatusCode = code ?? `HTTP_${httpStatus}`;
    const outcome: SecureIdCheckResult["outcome"] =
      httpStatus === 400 && code != null &&
      (code.startsWith("BANK_ACCOUNT_") || code === "IFSC_VALUE_INVALID")
        ? "invalid"
        : httpStatus === 422 && code != null && invalidBankCodes.has(code)
          ? "invalid"
          : httpStatus === 422 && code != null && reviewBankCodes.has(code)
            ? "needs_review"
            : "unavailable";
    return { ...unavailable(providerStatusCode), outcome };
  }

  const parsed = bankResponseSchema.safeParse(body);
  if (!parsed.success) return unavailable("INVALID_RESPONSE");

  const value = parsed.data;
  const code = safeCode(value.account_status_code);
  const status = safeCode(value.account_status);
  const registeredName = value.name_at_bank?.trim() || null;
  const common = {
    registeredName,
    nameMatchResult: safeCode(value.name_match_result),
    nameMatchScore: score(value.name_match_score),
    providerStatusCode: code ?? status ?? "MISSING_ACCOUNT_STATUS",
    providerReferenceId: reference(value.reference_id),
  };

  if (code && invalidBankCodes.has(code)) return { ...common, outcome: "invalid" };
  if (code && reviewBankCodes.has(code)) return { ...common, outcome: "needs_review" };
  if (status === "VALID" && code === "ACCOUNT_IS_VALID") {
    return {
      ...common,
      outcome: namesMatch(suppliedName, registeredName, value.name_match_result ?? null)
        ? "passed"
        : "needs_review",
    };
  }
  return { ...common, outcome: "unavailable" };
}

async function requestCheck(
  path: "/pan" | "/bank-account/sync",
  body: Record<string, string>,
  suppliedName: string,
  mapper: (body: unknown, suppliedName: string, status: number) => SecureIdCheckResult
): Promise<SecureIdCheckResult> {
  const clientId = CASHFREE_ClIENT_ID.trim();
  const secret = process.env.CASHFREE_SECRET_ID?.trim();
  if (!clientId || !secret) {
    console.error("[Cashfree Secure ID] Credentials are not configured", { path });
    return unavailable("CONFIGURATION_ERROR");
  }

  try {
    const response = await fixedIpFetch(`${BASE_URL}${path}`, {
      method: "POST",
      headers: {
        "x-client-id": clientId,
        "x-client-secret": secret,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });

    const text = await response.text();
    let payload: unknown = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      if (response.ok) {
        console.error("[Cashfree Secure ID] Non-JSON success response", { path, status: response.status });
        return unavailable("INVALID_RESPONSE");
      }
    }

    const result = mapper(payload, suppliedName, response.status);
    if (!response.ok) {
      console.error("[Cashfree Secure ID] Provider request failed", {
        path,
        status: response.status,
        code: result.providerStatusCode,
      });
    }
    return result;
  } catch (error) {
    const code = error instanceof FixedIpError
      ? safeCode(error.code) ?? "FIXED_IP_ERROR"
      : error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")
        ? "TIMEOUT"
        : "NETWORK_ERROR";
    console.error("[Cashfree Secure ID] Transport failed", { path, code });
    return unavailable(code);
  }
}

export function verifyCashfreePan(pan: string, name: string): Promise<SecureIdCheckResult> {
  return requestCheck(
    "/pan",
    { pan: pan.trim().toUpperCase(), name: cleanName(name, "pan") },
    name,
    mapPanVerificationResponse
  );
}

export function verifyCashfreeBankAccount(
  bankAccount: string,
  ifsc: string,
  name: string
): Promise<SecureIdCheckResult> {
  return requestCheck(
    "/bank-account/sync",
    {
      bank_account: bankAccount.trim(),
      ifsc: ifsc.trim().toUpperCase(),
      name: cleanName(name, "bank"),
    },
    name,
    mapBankVerificationResponse
  );
}