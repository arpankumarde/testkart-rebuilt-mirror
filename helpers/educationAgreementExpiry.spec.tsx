import { agreementExpiryStatus, endOfAgreementDay, istCalendarDate } from "./educationAgreementExpiry";
import { schema } from "../endpoints/admin/subscriptions/education-fee-agreement_POST.schema";

describe("education agreement validity records", () => {
  it("expires at the next midnight in India, not at the beginning of the selected day", () => {
    const end = endOfAgreementDay("2027-01-31")!;
    expect(end.toISOString()).toBe("2027-01-31T18:30:00.000Z");
    expect(istCalendarDate(new Date(end.getTime() - 1))).toBe("2027-01-31");
    const record = { expiryMode: "date" as const, expiresAt: end, subscriptionId: null, currentSubscriptionId: null };
    expect(agreementExpiryStatus(record, new Date(end.getTime() - 1))).toBe("active");
    expect(agreementExpiryStatus(record, end)).toBe("expired");
  });
  it("rejects invalid calendar dates", () => {
    expect(endOfAgreementDay("2027-02-30")).toBeNull();
    expect(endOfAgreementDay("2027-13-01")).toBeNull();
  });
  it("does not extend a recorded agreement when the selected plan term is renewed or replaced", () => {
    const expiresAt = new Date("2027-01-31T18:30:00Z");
    const record = { expiryMode: "subscription" as const, expiresAt, subscriptionId: 42, currentSubscriptionId: 42 };
    expect(agreementExpiryStatus(record, new Date("2027-01-30"))).toBe("active");
    expect(agreementExpiryStatus(record, expiresAt)).toBe("expired");
    expect(agreementExpiryStatus({ ...record, currentSubscriptionId: 43 }, new Date("2027-01-30"))).toBe("expired");
    expect(agreementExpiryStatus({ ...record, currentSubscriptionId: null }, new Date("2027-01-30"))).toBe("expired");
  });
  it("keeps old undated documentation valid and requires a paid-term reference for subscription expiry", () => {
    expect(agreementExpiryStatus({ expiryMode: "none", expiresAt: null, subscriptionId: null, currentSubscriptionId: null })).toBe("active");
    const base = { teacherId: 42, marketplace: 10, websiteApp: null, note: "" };
    expect(schema.safeParse({ ...base, expiryMode: "subscription" }).success).toBeFalse();
    expect(schema.safeParse({ ...base, expiryMode: "subscription", subscriptionId: 9, subscriptionEndsAt: "2027-01-31T18:30:00Z" }).success).toBeTrue();
    expect(schema.safeParse({ ...base, expiryMode: "date", endDate: "2000-01-01" }).success).toBeFalse();
  });
});