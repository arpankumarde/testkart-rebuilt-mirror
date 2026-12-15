import assert from "node:assert/strict";
import { test } from "node:test";
import {
  mapBankVerificationResponse,
  mapPanVerificationResponse,
} from "./cashfreeSecureId";

test("PAN: valid direct match passes", () => {
  assert.equal(mapPanVerificationResponse({
    valid: true, registered_name: "Anita Rao", name_match_result: "DIRECT_MATCH", pan_status: "VALID",
  }, "Anita Rao").outcome, "passed");
});

test("PAN: a poor match needs review", () => {
  assert.equal(mapPanVerificationResponse({
    valid: true, registered_name: "Anita Rao", name_match_result: "POOR_PARTIAL_MATCH", pan_status: "E",
  }, "Anita Rao").outcome, "needs_review");
});

test("PAN: invalid PAN is invalid", () => {
  assert.equal(mapPanVerificationResponse({ valid: false }, "Anita Rao").outcome, "invalid");
});

test("PAN: a missing valid field is unavailable", () => {
  assert.equal(mapPanVerificationResponse({ registered_name: "Anita Rao" }, "Anita Rao").outcome, "unavailable");
});

test("bank: valid account with matching name passes", () => {
  assert.equal(mapBankVerificationResponse({
    account_status: "VALID", account_status_code: "ACCOUNT_IS_VALID",
    name_at_bank: "Anita Rao", name_match_result: "GOOD_PARTIAL_MATCH",
  }, "Anita Rao").outcome, "passed");
});

test("bank: invalid account is invalid", () => {
  assert.equal(mapBankVerificationResponse({
    account_status: "INVALID", account_status_code: "INVALID_ACCOUNT_FAIL",
  }, "Anita Rao").outcome, "invalid");
});

test("bank: offline provider is unavailable", () => {
  assert.equal(mapBankVerificationResponse({
    account_status: "FAILED", account_status_code: "BENEFICIARY_BANK_OFFLINE",
  }, "Anita Rao").outcome, "unavailable");
});

test("bank: lowercase 422 provider code is classified", () => {
  const result = mapBankVerificationResponse({ code: "invalid_ifsc_fail" }, "Anita Rao", 422);
  assert.equal(result.outcome, "invalid");
  assert.equal(result.providerStatusCode, "INVALID_IFSC_FAIL");
});

test("bank: IP validation failure cannot pass", () => {
  const result = mapBankVerificationResponse({ code: "ip_validation_failed" }, "Anita Rao", 403);
  assert.equal(result.outcome, "unavailable");
  assert.equal(result.providerStatusCode, "IP_VALIDATION_FAILED");
});

test("PAN: absent match result falls back to sorted, normalised names", () => {
  assert.equal(mapPanVerificationResponse({
    valid: true, pan_status: "VALID", registered_name: "Rao, Anita",
  }, "Anita Rao").outcome, "passed");
  assert.equal(mapPanVerificationResponse({
    valid: true, pan_status: "VALID", registered_name: "Other Person",
  }, "Anita Rao").outcome, "needs_review");
});

test("bank: absent match result requires equal normalised names", () => {
  const account = {
    account_status: "VALID",
    account_status_code: "ACCOUNT_IS_VALID",
  };
  assert.equal(mapBankVerificationResponse({
    ...account, name_at_bank: "Rao, Anita",
  }, "Anita Rao").outcome, "passed");
  assert.equal(mapBankVerificationResponse({
    ...account, name_at_bank: "Other Person",
  }, "Anita Rao").outcome, "needs_review");
  assert.equal(mapBankVerificationResponse(account, "Anita Rao").outcome, "needs_review");
});