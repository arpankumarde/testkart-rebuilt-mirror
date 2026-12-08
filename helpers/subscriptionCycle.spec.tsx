import { exceedsUpiAutopay, mandateLimit, mandateSchedule, planBillingCycle } from "./subscriptionCycle";

describe("subscriptionCycle", () => {
  it("reads the period from billing_cycle, then from length", () => {
    expect(planBillingCycle({ billingCycle: "quarterly", durationDays: 90 })).toBe("quarterly");
    expect(planBillingCycle({ billingCycle: "yearly", durationDays: 365 })).toBe("yearly");
    expect(planBillingCycle({ billingCycle: "monthly", durationDays: 30 })).toBe("monthly");
    expect(planBillingCycle({ billingCycle: "monthly", durationDays: 90 })).toBe("quarterly");
    expect(planBillingCycle({ billingCycle: "none", durationDays: 36500 })).toBe("none");
  });

  it("registers quarterly and yearly autopay as ADHOC and keeps monthly fixed", () => {
    expect(mandateSchedule("quarterly").billingCycle).toBe("ADHOC");
    expect(mandateSchedule("quarterly").frequency).toBe("QUARTERLY");
    expect(mandateSchedule("monthly").billingCycle).toBe("MONTHLY");
    expect(mandateSchedule("yearly").billingCycle).toBe("ADHOC");
    expect(mandateSchedule("yearly").frequency).toBe("YEARLY");
  });

  it("flags plans above the UPI autopay cap", () => {
    expect(exceedsUpiAutopay(19990)).toBeTrue();
    expect(exceedsUpiAutopay(15000)).toBeFalse();
    expect(exceedsUpiAutopay(5997)).toBeFalse();
  });

  it("sets the mandate limit per plan and period, else the plan price", () => {
    const plan = (name: string, price: string, billingCycle: string, durationDays: number) => ({ name, price, billingCycle, durationDays });
    expect(mandateLimit(plan("Starter Plan", "897.00", "quarterly", 90))).toBe(5000);
    expect(mandateLimit(plan("Starter Plan", "2990.00", "yearly", 365))).toBe(6000);
    expect(mandateLimit(plan("Individual Plan", "5997.00", "quarterly", 90))).toBe(12000);
    expect(mandateLimit(plan("Individual Plan", "19990.00", "yearly", 365))).toBe(30000);
    expect(mandateLimit(plan("Starter Plan", "299.00", "monthly", 30))).toBe(299);
    expect(mandateLimit(plan("Business Plan", "45000.00", "yearly", 365))).toBe(45000);
    expect(mandateLimit(plan("Starter Plan", "7000.00", "yearly", 365))).toBe(7000);
  });
});