import React, { useState } from "react";
import { Check, Eye, EyeOff, Info, Loader2, Scale, Sparkles, Wallet } from "lucide-react";
import { Skeleton } from "./Skeleton";
import { Switch } from "./Switch";
import { Button } from "./Button";
import { TeacherPlanCompareDialog, type PlanCompareColumn } from "./TeacherPlanCompareDialog";
import { useSubscriptionPlansQuery } from "../helpers/useTeacherSubscription";
import { PLAN_LIMITS } from "../helpers/planLimits";
import { CYCLE_MONTHS, CYCLE_UNIT, exceedsUpiAutopay, mandateLimit, planBillingCycle, type SellableCycle } from "../helpers/subscriptionCycle";
import styles from "./TeacherSubscriptionAvailablePlans.module.css";

const PlansSkeleton: React.FC = () => (
  <div className={styles.plansGrid} aria-hidden>
    {[...Array(4)].map((_, i) => (
      <div key={i} className={styles.planCard}>
        <Skeleton style={{ height: "1.5rem", width: "7rem" }} />
        <Skeleton style={{ height: "1rem", width: "90%" }} />
        <Skeleton style={{ height: "2.5rem", width: "8rem", marginTop: "0.5rem" }} />
        <Skeleton style={{ height: "3.5rem", width: "100%" }} />
        <Skeleton style={{ height: "1rem", width: "85%" }} />
        <Skeleton style={{ height: "1rem", width: "75%" }} />
        <Skeleton style={{ height: "2.75rem", width: "100%", marginTop: "auto" }} />
      </div>
    ))}
  </div>
);

export type SelectablePlan = { id: number; name: string; price: number; durationDays: number };

export type BusinessApplicationState = {
  status: "pending" | "contacted" | "approved" | "rejected";
  /** Set once an admin approved and priced the plan; the teacher pays it to switch Business on. */
  offer: (SelectablePlan & { platformFeePercentage: number; billingCycle: string }) | null;
} | null;

export interface AvailablePlansProps {
  id?: string;
  plansQuery: ReturnType<typeof useSubscriptionPlansQuery>;
  hasActiveSub: boolean;
  currentPlanId?: number;
  currentPlanName?: string;
  isInitiatingPayment: boolean;
  paymentMode: "normal" | "recurring";
  walletBalance: number;
  useWalletBalance: boolean;
  setUseWalletBalance: (val: boolean) => void;
  // Plan id to the price the server charges for its first month (payment-info introOffers); the only source of the offer here.
  introOfferPrices?: Record<number, number>;
  businessApplication?: BusinessApplicationState;
  isApplyingBusiness?: boolean;
  onApplyBusiness?: () => void;
  onSelectPlan: (plan: SelectablePlan) => void;
}

const PLAN_RANK: Record<string, number> = { Free: 0, Starter: 1, Individual: 2, Business: 3 };

export const getPlanBaseName = (name: string) => {
  const lower = name.toLowerCase();
  if (lower.includes("free")) return "Free";
  if (lower.includes("starter")) return "Starter";
  if (lower.includes("individual")) return "Individual";
  if (lower.includes("business")) return "Business";
  return null;
};

// True when some plan ranks above the given one, i.e. the upgrade grid has cards to show.
export const hasPlanAbove = (planName: string | undefined) =>
  (PLAN_RANK[getPlanBaseName(planName ?? "") ?? "Free"] ?? 0) < PLAN_RANK.Business;

const formatInr = (amount: number) => (Math.round(amount * 100) / 100).toLocaleString("en-IN");

const publishCapLabel = (limit: number | null) =>
  limit === null ? "unlimited" : limit === 0 ? "not included" : limit.toLocaleString("en-IN");

const BUSINESS_FEATURES = [
  "Everything in Individual, with no limits",
  "Student sponsorships at your applicable platform fee",
  "Unlimited test series, courses, study notes and bundles",
  "Unlimited active promo codes",
  "Unlimited AI-generated questions every day",
  "Your own branded mobile app for your students",
  "Connect your own custom domain to your teacher page",
  "Pricing and billing period set for your institute",
  "Dedicated support for your institute",
];

export const TeacherSubscriptionAvailablePlans: React.FC<AvailablePlansProps> = ({
  id,
  plansQuery,
  hasActiveSub,
  currentPlanId,
  currentPlanName,
  isInitiatingPayment,
  paymentMode,
  walletBalance,
  useWalletBalance,
  setUseWalletBalance,
  introOfferPrices = {},
  businessApplication = null,
  isApplyingBusiness = false,
  onApplyBusiness,
  onSelectPlan,
}) => {
  const [cycle, setCycle] = useState<SellableCycle>("quarterly");
  const [termsOpen, setTermsOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);

  type PlanRow = NonNullable<typeof plansQuery.data>[number];
  const byTier: Record<string, Partial<Record<SellableCycle | "none", PlanRow>>> = {
    Free: {},
    Starter: {},
    Individual: {},
  };
  plansQuery.data?.forEach((plan) => {
    const baseName = getPlanBaseName(plan.name);
    if (!baseName || baseName === "Business") return;
    const planCycle = planBillingCycle(plan);
    // Monthly plans are no longer sold; teachers already on one keep it until autopay is switched off.
    if (planCycle === "monthly") return;
    byTier[baseName][planCycle] = plan;
  });

  const paidTiers = ["Starter", "Individual"]
    .map((tier) => byTier[tier][cycle])
    .filter((plan): plan is PlanRow => !!plan);
  const freePlan = byTier.Free.none ?? null;

  // On a paid plan the grid only offers upgrades: Free and the current tier are
  // left out. Cancelling stays a visible action on the "Your plan" card above.
  const currentBaseName = getPlanBaseName(currentPlanName ?? "") ?? "Free";
  const currentRank = PLAN_RANK[currentBaseName] ?? 0;
  const isPaidActive = hasActiveSub && currentRank > 0;
  const tierCards = [freePlan, ...paidTiers]
    .filter((plan): plan is PlanRow => !!plan)
    .filter((plan) => !isPaidActive || (PLAN_RANK[getPlanBaseName(plan.name) ?? ""] ?? 0) > currentRank);
  const showBusiness = currentBaseName !== "Business";

  if (isPaidActive && plansQuery.data && tierCards.length === 0 && !showBusiness) return null;

  const unit = CYCLE_UNIT[cycle];

  const introOfferSummary = (plansQuery.data ?? []).flatMap((plan) => {
    const introPrice = introOfferPrices[plan.id];
    const baseName = getPlanBaseName(plan.name);
    const period = planBillingCycle(plan) === "yearly" ? "yearly" : "quarterly";
    return introPrice !== undefined && baseName ? [`${baseName} ${period} ₹${formatInr(introPrice)}`] : [];
  });

  const businessOffer = businessApplication?.status === "approved" ? businessApplication.offer : null;
  const offerCycle = businessOffer ? planBillingCycle(businessOffer) : null;
  const offerUnit = offerCycle && offerCycle !== "none" ? CYCLE_UNIT[offerCycle] : "period";
  const businessAction = (() => {
    if (businessOffer) {
      return {
        label: `Pay ₹${formatInr(businessOffer.price)} to activate`,
        disabled: isInitiatingPayment,
        onClick: () => onSelectPlan(businessOffer),
      };
    }
    if (businessApplication?.status === "pending" || businessApplication?.status === "contacted") {
      return { label: "Application under review", disabled: true, onClick: () => undefined };
    }
    return {
      label: isApplyingBusiness ? "Sending..." : businessApplication?.status === "rejected" ? "Apply again" : "Apply for Business",
      disabled: isApplyingBusiness || !onApplyBusiness,
      onClick: () => onApplyBusiness?.(),
    };
  })();

  // Shared by the plan cards and the compare modal so both show the same prices.
  const describePlan = (plan: PlanRow) => {
    const baseName = getPlanBaseName(plan.name) || "";
    const isFree = baseName === "Free";
    const isCurrentPlan = currentPlanId === plan.id;
    const price = Number(plan.price);
    const fee = Number(plan.platformFeePercentage);
    const introOfferPrice = isCurrentPlan ? undefined : introOfferPrices[plan.id];
    const showIntroOffer = introOfferPrice !== undefined;
    /* Display only: the headline is the monthly equivalent; the charge is still the full period price. */
    const monthlyPrice = Math.round(price / CYCLE_MONTHS[cycle]);
    const actionLabel = isCurrentPlan
      ? "Your current plan"
      : isFree
        ? "Start free"
        : showIntroOffer
          ? `Start for ₹${formatInr(introOfferPrice)}`
          : isPaidActive
            ? `Upgrade to ${baseName}`
            : `Choose ${baseName}`;
    return {
      baseName,
      isFree,
      isCurrentPlan,
      price,
      fee,
      introOfferPrice,
      showIntroOffer,
      isFeatured: !isCurrentPlan && baseName === "Starter",
      monthlyPrice,
      payable: introOfferPrice ?? price,
      actionLabel,
      select: () => onSelectPlan({ id: plan.id, name: plan.name, price, durationDays: plan.durationDays }),
    };
  };

  const COMPARE_TAG = { Free: "Basic", Starter: "Recommended", Individual: "Best value" } as const;
  const currentAction = { label: "Your current plan", disabled: true };

  const compareColumns: PlanCompareColumn[] = (["Free", "Starter", "Individual"] as const).map((tier) => {
    const plan = tier === "Free" ? freePlan : byTier[tier][cycle];
    const isPaidTier = isPaidActive && currentBaseName === tier;
    const isBelowCurrent = isPaidActive && PLAN_RANK[tier] < currentRank;
    if (!plan) {
      return {
        tier,
        price: "-",
        fee: null,
        isCurrent: isPaidTier,
        isFeatured: false,
        action: isPaidTier ? currentAction : { label: "Not available", disabled: true },
      };
    }
    const info = describePlan(plan);
    const isCurrent = info.isCurrentPlan || isPaidTier;
    return {
      tier,
      tag: isCurrent ? "Your plan" : COMPARE_TAG[tier],
      price: info.isFree ? "₹0" : `₹${formatInr(info.monthlyPrice)}`,
      pricePeriod: info.isFree ? "forever" : "/month",
      priceNote: info.isFree
        ? "No card needed"
        : info.showIntroOffer
          ? `First month ₹${formatInr(info.introOfferPrice ?? 0)}, then ₹${formatInr(info.price)}/${unit}`
          : `₹${formatInr(info.price)} billed ${cycle}`,
      hasOffer: info.showIntroOffer,
      fee: info.fee,
      isCurrent,
      isFeatured: info.isFeatured && !isBelowCurrent,
      action: isCurrent
        ? currentAction
        : isBelowCurrent
          ? { label: "Included in your plan", disabled: true }
          : { label: info.actionLabel, onClick: info.select, disabled: isInitiatingPayment },
    };
  });
  compareColumns.push({
    tier: "Business",
    tag: showBusiness ? "Custom" : "Your plan",
    price: businessOffer ? `₹${formatInr(businessOffer.price)}` : "Custom",
    pricePeriod: businessOffer ? `/${offerUnit}` : undefined,
    priceNote: businessOffer ? "Your price, set by our team" : "Priced for your institute",
    fee: businessOffer ? businessOffer.platformFeePercentage : null,
    isCurrent: !showBusiness,
    isFeatured: false,
    action: showBusiness ? businessAction : currentAction,
  });

  return (
    <section id={id} className={styles.plansSection} aria-labelledby="plans-title">
      <div className={styles.sectionHead}>
        <div className={styles.sectionIntro}>
          <h2 id="plans-title" className={styles.sectionTitle}>
            {isPaidActive ? "Upgrade your plan" : "Plans"}
          </h2>
          <p className={styles.sectionLede}>
            Every plan lets you sell test series, courses, study notes and bundles. Higher plans raise your
            limits, lower your fee and add more AI questions.
          </p>
        </div>

        <div className={styles.headActions}>
          {plansQuery.data && (
            <button
              type="button"
              className={styles.compareBtn}
              aria-haspopup="dialog"
              onClick={() => setCompareOpen(true)}
            >
              <Scale size={16} aria-hidden />
              Compare plans
            </button>
          )}
          <div className={styles.billingToggle} role="group" aria-label="Billing period">
            <button
              type="button"
              aria-pressed={cycle === "quarterly"}
              className={styles.toggleBtn}
              onClick={() => setCycle("quarterly")}
            >
              Quarterly
            </button>
            <button
              type="button"
              aria-pressed={cycle === "yearly"}
              className={styles.toggleBtn}
              onClick={() => setCycle("yearly")}
            >
              Yearly <span className={styles.saveBadge}>2 months free</span>
            </button>
          </div>
        </div>
      </div>

      {plansQuery.data && (
        <TeacherPlanCompareDialog
          open={compareOpen}
          onOpenChange={setCompareOpen}
          columns={compareColumns}
          cycle={cycle}
          onCycleChange={setCycle}
        />
      )}

      {paymentMode === "normal" && walletBalance > 0 && (
        <div className={styles.walletBar}>
          <span className={styles.walletIcon} aria-hidden>
            <Wallet size={18} />
          </span>
          <div className={styles.walletInfo}>
            <span className={styles.walletLabel}>Available balance</span>
            <span className={styles.walletAmount}>₹{formatInr(walletBalance)}</span>
          </div>
          <label htmlFor="use-wallet" className={styles.walletToggle}>
            Use it for this plan
            <Switch id="use-wallet" checked={useWalletBalance} onCheckedChange={setUseWalletBalance} />
          </label>
        </div>
      )}

      {plansQuery.isPending && <PlansSkeleton />}

      {plansQuery.isError && !plansQuery.data && (
        <div className={styles.errorBox}>
          <p>We could not load the plans.</p>
          <Button variant="outline" size="sm" onClick={() => plansQuery.refetch()}>
            Try again
          </Button>
        </div>
      )}

      {plansQuery.data && (
        <div className={styles.plansGrid}>
          {tierCards.map((plan) => {
            const {
              baseName,
              isFree,
              isCurrentPlan,
              price,
              fee,
              introOfferPrice,
              showIntroOffer,
              isFeatured,
              monthlyPrice,
              payable,
              actionLabel,
              select,
            } = describePlan(plan);
            const overUpi = !isFree && paymentMode === "recurring" && exceedsUpiAutopay(mandateLimit(plan));

            const tag = isCurrentPlan
              ? "Your plan"
              : showIntroOffer
                ? `First month ₹${formatInr(introOfferPrice ?? 0)}`
                : baseName === "Starter"
                  ? "Recommended"
                  : baseName === "Individual"
                    ? "Best value"
                    : null;

            const priceNote = isFree
              ? "No card needed"
              : showIntroOffer
                ? `then ₹${formatInr(price)}/${unit} from month 2`
                : `₹${formatInr(price)} billed ${cycle}`;

            const features = (Array.isArray(plan.features) ? (plan.features as unknown[]) : [])
              .map((feature) => String(feature))
              .filter((feature) => !/platform fee/i.test(feature));

            const showWalletSplit = useWalletBalance && paymentMode === "normal" && !isFree && walletBalance > 0;

            return (
              <article
                key={plan.id}
                className={`${styles.planCard} ${isFeatured ? styles.featured : ""} ${isCurrentPlan ? styles.current : ""}`}
                aria-label={`${baseName} plan`}
              >
                {isFeatured && tag && (
                  <span className={styles.ribbon}>
                    <Sparkles size={14} strokeWidth={2.25} aria-hidden />
                    {tag}
                  </span>
                )}
                <div className={styles.planHeader}>
                  <h3 className={styles.planName}>{baseName}</h3>
                  {tag && !isFeatured && (
                    <span className={`${styles.tag} ${isCurrentPlan ? styles.tagCurrent : showIntroOffer ? styles.tagOffer : ""}`}>
                      {tag}
                    </span>
                  )}
                </div>
                {plan.description && <p className={styles.planDescription}>{plan.description}</p>}

                <div className={styles.priceBlock}>
                  <p className={styles.price}>
                    {isFree ? "₹0" : `₹${formatInr(showIntroOffer ? payable : monthlyPrice)}`}
                    <span className={styles.pricePeriod}>
                      {isFree ? "forever" : showIntroOffer ? "/first month" : "/month"}
                    </span>
                  </p>
                  <p className={styles.priceNote}>{priceNote}</p>
                </div>

                <div className={styles.feeRow}>
                  <span className={styles.feeValue}>{formatInr(fee)}%</span>
                  <span className={styles.feeText}>
                    <strong>platform fee</strong>
                    You keep ₹{formatInr(100 - fee)} of every ₹100
                  </span>
                </div>

                {showWalletSplit && (
                  <p className={styles.walletSplit}>
                    {walletBalance >= payable
                      ? "Fully covered by your balance"
                      : `₹${formatInr(walletBalance)} from balance, ₹${formatInr(payable - walletBalance)} online`}
                  </p>
                )}

                {overUpi && (
                  <p className={styles.walletSplit}>
                    Above UPI autopay's ₹15,000 limit, so set up autopay with a card or net banking.
                  </p>
                )}

                {features.length > 0 && (
                  <ul className={styles.features}>
                    {features.map((feature, idx) => (
                      <li key={idx}>
                        <span className={styles.check} aria-hidden>
                          <Check size={12} strokeWidth={3} />
                        </span>
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <Button
                  className={`${styles.planButton} ${isFeatured ? styles.planButtonPrimary : ""}`}
                  onClick={select}
                  disabled={isCurrentPlan || isInitiatingPayment}
                  aria-busy={isInitiatingPayment || undefined}
                >
                  {isInitiatingPayment && !isCurrentPlan ? (
                    <>
                      <Loader2 size={16} className={styles.spinner} aria-hidden /> Processing...
                    </>
                  ) : (
                    actionLabel
                  )}
                </Button>
              </article>
            );
          })}

          {showBusiness && (
            <article className={`${styles.planCard} ${styles.business}`} aria-label="Business plan">
              <div className={styles.planHeader}>
                <h3 className={styles.planName}>Business</h3>
                <span className={styles.tag}>For institutes</span>
              </div>
              <p className={styles.planDescription}>Best for professional coaching institutes</p>

              <div className={styles.priceBlock}>
                <p className={styles.price}>
                  {businessOffer ? `₹${formatInr(businessOffer.price)}` : "Custom"}
                  <span className={styles.pricePeriod}>{businessOffer ? `/${offerUnit}` : " pricing"}</span>
                </p>
                <p className={styles.priceNote}>
                  {businessOffer ? "Your price, set by our team" : "Apply and our team will contact you"}
                </p>
              </div>

              {businessOffer && (
                <div className={styles.feeRow}>
                  <span className={styles.feeValue}>{formatInr(businessOffer.platformFeePercentage)}%</span>
                  <span className={styles.feeText}>
                    <strong>platform fee</strong>
                    You keep ₹{formatInr(100 - businessOffer.platformFeePercentage)} of every ₹100
                  </span>
                </div>
              )}

              <ul className={styles.features}>
                {BUSINESS_FEATURES.map((feature) => (
                  <li key={feature}>
                    <span className={styles.check} aria-hidden>
                      <Check size={12} strokeWidth={3} />
                    </span>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <Button
                className={`${styles.planButton} ${businessOffer ? styles.planButtonPrimary : ""}`}
                onClick={businessAction.onClick}
                disabled={businessAction.disabled}
              >
                {businessAction.label}
              </Button>
            </article>
          )}
        </div>
      )}

      {plansQuery.data && (
        <button
          type="button"
          className={styles.termsToggle}
          aria-expanded={termsOpen}
          aria-controls="plan-terms"
          onClick={() => setTermsOpen((open) => !open)}
        >
          {termsOpen ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
          {termsOpen ? "Hide plan terms" : "View plan terms"}
        </button>
      )}

      {plansQuery.data && termsOpen && (
        <div id="plan-terms" className={styles.note}>
          <Info size={18} aria-hidden />
          <div>
            {introOfferSummary.length > 0 && (
              <p>
                First month on autopay: {introOfferSummary.join(", ")}. Autopay then charges the plan's full price when
                the first month ends and again each quarter or year, as the plan renews, unless you cancel first. Promo
                codes can't be combined with this offer.
              </p>
            )}
            <p>
              Limits apply to new items only: anything already live stays live. Published items of each type:
              Free {publishCapLabel(PLAN_LIMITS.Free.publish.testSeries)}, Starter{" "}
              {publishCapLabel(PLAN_LIMITS.Starter.publish.testSeries)}, Individual{" "}
              {publishCapLabel(PLAN_LIMITS.Individual.publish.testSeries)} and Business{" "}
              {publishCapLabel(PLAN_LIMITS.Business.publish.testSeries)}.
            </p>
            <p>
              Your fee is locked in at the moment of each sale, so past sales keep the rate they were sold at even
              after you switch plans.
            </p>
          </div>
        </div>
      )}
    </section>
  );
};
