import { renderSubscriptionTransactionNotification } from "./subscriptionTransactionNotification";

describe("internal subscription payment email", () => {
  const payment = {
    id: 42, teacherId: 123, teacherName: "Example Academy", planName: "Starter",
    paymentMethod: "payu", paymentReference: "payment-123", amount: 2990, createdAt: new Date("2026-12-25T19:00:00Z"),
  };
  it("addresses the same mailbox as product sales and includes the recorded details", () => {
    const email = renderSubscriptionTransactionNotification(payment);
    expect(email.to).toBe("transactions@testkart.in");
    expect(email.subject).toBe("New Subscription Payment Completed - #42");
    expect(email.html).toContain("Example Academy");
    expect(email.html).toContain("Starter");
    expect(email.html).toContain("2,990.00");
    expect(email.html).toContain("payment-123");
  });
  it("uses a stable per-payment duplicate protection key for new subscriptions and renewals", () => {
    const email = renderSubscriptionTransactionNotification({...payment,paymentMethod:"payu_recurring"});
    expect(email.html).toContain("PayU Autopay");
    expect(email.idempotencyKey).toBe(renderSubscriptionTransactionNotification(payment).idempotencyKey);
    expect(email.idempotencyKey).not.toBe(renderSubscriptionTransactionNotification({...payment,id:43}).idempotencyKey);
  });
  it("keeps a split payment in one email and escapes teacher-supplied HTML", () => {
    const email = renderSubscriptionTransactionNotification({...payment,teacherName:"Academy <script>",amount:1990,walletPortion:1000});
    expect(email.html).toContain("Gateway payment");
    expect(email.html).toContain("Wallet portion");
    expect(email.html).toContain("2,990.00");
    expect(email.html).not.toContain("Academy <script>");
  });
});