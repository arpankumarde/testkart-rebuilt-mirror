import { Example } from "@floot/examples";
import { TeacherSubscriptionAvailablePlans, type AvailablePlansProps } from "./TeacherSubscriptionAvailablePlans";

const plan = (id: number, name: string, price: number, fee: number, billingCycle: string, durationDays: number, description: string, features: string[]) => ({
  id,
  name,
  price: String(price),
  platformFeePercentage: String(fee),
  billingCycle,
  durationDays,
  description,
  features,
});

const plans = [
  plan(1, "Free", 0, 28, "none", 0, "Start for free with all core features", [
    "Publish up to 10 of each type",
    "Live tests and live courses",
    "Bulk question upload",
    "50 AI questions a day",
    "MCP access for your AI tools",
    "Sales and student analytics",
    "Email support",
  ]),
  plan(2, "Starter Quarterly", 897, 25, "quarterly", 90, "Get verified and unlock promo codes, sponsorships and expiry plans", [
    "Everything in Free, plus:",
    "Publish up to 25 of each type",
    "Verified teacher badge",
    "3 active promo codes",
    "Sponsor 10 students a month",
    "Up to 3 time-limited price plans",
    "300 AI questions a day",
    "Email and WhatsApp support",
  ]),
  plan(3, "Individual Quarterly", 5997, 20, "quarterly", 90, "Lower fees and higher limits for growing educators", [
    "Everything in Starter, plus:",
    "Publish up to 50 of each type",
    "10 active promo codes",
    "Sponsor 100 students a month",
    "Custom domain for your page",
    "1,000 AI questions a day",
    "Priority support",
  ]),
];

const baseProps: AvailablePlansProps = {
  plansQuery: { data: plans, isPending: false, isError: false, refetch: () => undefined } as unknown as AvailablePlansProps["plansQuery"],
  hasActiveSub: false,
  currentPlanId: 1,
  currentPlanName: "Free",
  isInitiatingPayment: false,
  paymentMode: "recurring",
  walletBalance: 0,
  useWalletBalance: false,
  setUseWalletBalance: () => undefined,
  onApplyBusiness: () => undefined,
  onSelectPlan: () => undefined,
};

export default function Showcase() {
  return (
    <>
      <h1>TeacherSubscriptionAvailablePlans</h1>
      <p>The plan grid on Fees and billing. The recommended plan rises above the row with a full-width band across its top.</p>

      <Example title="Teacher on Free" fullBleed>
        <TeacherSubscriptionAvailablePlans {...baseProps} />
      </Example>

      <Example title="First month offer" fullBleed>
        <TeacherSubscriptionAvailablePlans {...baseProps} introOfferPrices={{ 2: 1, 3: 199 }} />
      </Example>
    </>
  );
}
