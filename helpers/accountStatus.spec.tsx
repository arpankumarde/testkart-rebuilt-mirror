import { getAccountStatus } from "./accountStatus";

const NOW = new Date("2026-12-20T15:00:00Z");
const past = "2026-12-20T14:00:00Z";
const future = "2026-12-21T14:00:00Z";

describe("getAccountStatus", () => {
  it("reads an ordinary account as active", () => {
    expect(getAccountStatus({ isActive: true, suspensionKind: null, suspendedUntil: null }, NOW)).toBe("active");
  });

  it("reads a suspension as suspended even when is_active was left true", () => {
    expect(getAccountStatus({ isActive: true, suspensionKind: "suspended", suspendedUntil: null }, NOW)).toBe("suspended");
    expect(getAccountStatus({ isActive: true, suspensionKind: "suspended", suspendedUntil: future }, NOW)).toBe("suspended");
  });

  it("reads a ban as banned even when is_active was left true", () => {
    expect(getAccountStatus({ isActive: true, suspensionKind: "banned", suspendedUntil: null }, NOW)).toBe("banned");
  });

  it("lifts a suspension whose end date has passed", () => {
    expect(getAccountStatus({ isActive: false, suspensionKind: "suspended", suspendedUntil: past }, NOW)).toBe("active");
    expect(getAccountStatus({ isActive: true, suspensionKind: "suspended", suspendedUntil: past }, NOW)).toBe("active");
  });

  it("keeps the old reading for an inactive account with no suspension kind", () => {
    expect(getAccountStatus({ isActive: false, suspensionKind: null, suspendedUntil: null }, NOW)).toBe("suspended");
    expect(getAccountStatus({ isActive: false, suspensionKind: null, suspendedUntil: past }, NOW)).toBe("active");
  });
});
