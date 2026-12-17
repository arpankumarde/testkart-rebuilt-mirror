import React from "react";
import { ArrowDown, Loader2, RefreshCw, AlertTriangle } from "lucide-react";
import { Button } from "./Button";
import { Skeleton } from "./Skeleton";
import { useSubscriptionStatusQuery, useSubscriptionUsageQuery } from "../helpers/useTeacherSubscription";
import { useTeacherPlatformFeeQuery } from "../helpers/useTeacherPlatformFee";
import { useTeacherStore } from "../helpers/useTeacherStore";
import { currentPlanBrandedFee } from "../helpers/currentPlanBrandedFee";
import { DEFAULT_TEACHER_PLATFORM_FEE } from "../helpers/teacherPlatformFeeDefault";
import { CYCLE_UNIT, planBillingCycle } from "../helpers/subscriptionCycle";
import { PLAN_LIMITS } from "../helpers/planLimits";
import styles from "./CurrentSubscriptionStatus.module.css";

interface CurrentSubscriptionStatusProps {
  statusQuery: ReturnType<typeof useSubscriptionStatusQuery>;
  paymentMode: "normal" | "recurring";
  // Recurring mode only: the teacher's autopay mandate is live.
  autopayActive: boolean;
  // There is a plan above the current one, so the plan list below has something to show.
  hasHigherPlan: boolean;
  // A paid plan whose autopay was cancelled can be bought again to restart it.
  canRestartAutopay: boolean;
  isStartingPayment: boolean;
  isCancelling: boolean;
  onViewPlans: () => void;
  onRestartAutopay: () => void;
  onPayNow: () => void;
  onCancel: () => void;
}

const formatDate = (value: Date | string | null | undefined) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

const formatNumber = (value: number) =>
  (Math.round(value * 100) / 100).toLocaleString("en-IN");

const shortPlanName = (name: string) => name.replace(/\s+plan$/i, "");

const FeeSplit: React.FC<{ fee: number; custom?: boolean; baseFee: number; branded: ReturnType<typeof currentPlanBrandedFee> }> = ({ fee, custom, baseFee, branded }) => {
  const keep = Math.max(0, 100 - fee);
  return (
    <div className={styles.feeCard}>
      <dl className={`${styles.feeRow} ${branded ? styles.dualFees : ""}`}>
        <div className={styles.feeColumn}>
          <dt className={styles.feeLabel}>Marketplace fee</dt>
          <dd className={styles.feeValue}>{formatNumber(fee)}%</dd>
          <dd className={styles.feeHint}>Keep ₹{formatNumber(keep)}/₹100</dd>
        </div>
        {branded && <div className={styles.feeColumn}>
          <dt className={styles.feeLabel}>Website & app fee</dt>
          <dd className={styles.feeValue}>{branded.rate == null ? "—" : formatNumber(branded.rate) + "%"}</dd>
          <dd className={styles.feeHint}>{branded.label}</dd>
        </div>}
      </dl>
      <p className={styles.feeFoot}>
        {custom ? "Eligible educational sales only; other transactions retain the base " + formatNumber(baseFee) + "% rate. " : ""}Past sales retain their original fee.
      </p>
    </div>
  );
};

export const CurrentSubscriptionStatus: React.FC<CurrentSubscriptionStatusProps> = ({
  statusQuery,
  paymentMode,
  autopayActive,
  hasHigherPlan,
  canRestartAutopay,
  isStartingPayment,
  isCancelling,
  onViewPlans,
  onRestartAutopay,
  onPayNow,
  onCancel,
}) => {
  const subscription = statusQuery.data;
  const usageQuery = useSubscriptionUsageQuery();
  const feeQuery = useTeacherPlatformFeeQuery();
  const businessActive = !!subscription && subscription.status === "active" && subscription.planPrice > 0 &&
    /business/i.test(subscription.planName) && (!subscription.endDate || new Date(subscription.endDate).getTime() >= Date.now());
  const storeQuery = useTeacherStore(statusQuery.isSuccess && !businessActive);
  const customLimits = !!usageQuery.data?.customLimits;

  if (statusQuery.isPending) {
    return (
      <section className={styles.hero} aria-label="Your plan" aria-busy="true">
        <div className={`${styles.card} ${styles.loadingCard}`}>
          <div className={styles.content}>
            <Skeleton style={{ height: "1.25rem", width: "6rem" }} />
            <Skeleton style={{ height: "2.25rem", width: "12rem" }} />
            <Skeleton style={{ height: "1rem", width: "70%" }} />
            <Skeleton style={{ height: "3rem", width: "100%" }} />
          </div>
          <Skeleton style={{ height: "13rem", width: "100%", borderRadius: "1.25rem" }} />
        </div>
      </section>
    );
  }

  if (statusQuery.isError && !subscription) {
    return (
      <section className={styles.hero} aria-label="Your plan">
        <div className={styles.errorCard}>
          <p>We could not load your plan right now.</p>
          <Button variant="outline" size="sm" onClick={() => statusQuery.refetch()}>
            Try again
          </Button>
        </div>
      </section>
    );
  }

  const baseFee = feeQuery.data?.platformFeePercentage ?? subscription?.platformFeePercentage ?? DEFAULT_TEACHER_PLATFORM_FEE;
  const agreement = feeQuery.data?.educationAgreement;
  const customRate = agreement?.applicableMarketplaceRate;
  const fee = customRate ?? baseFee;
  const branded = currentPlanBrandedFee({ businessActive, websiteState: storeQuery.data?.store?.state, agreement });
  const isPaid = !!subscription && subscription.planPrice > 0;
  const isActive = subscription?.status === "active";
  // In Recurring mode only a live mandate renews a plan; a cancelled plan
  // stays active until its end date and then moves to the standard fee.
  const willRenew =
    isPaid && !!subscription?.autoRenew && (paymentMode === "normal" || autopayActive);
  const endDate = formatDate(subscription?.endDate);
  const hasTrialRate =
    subscription?.platformFeeOverride !== null && subscription?.platformFeeOverride !== undefined;
  const hasSpecialRate = customRate != null || (!!subscription && (subscription.hasAccountFeeOverride || hasTrialRate));

  const title = isPaid ? shortPlanName(subscription!.planName) : "Free";
  const cycle = subscription
    ? planBillingCycle({ billingCycle: subscription.planBillingCycle ?? "", durationDays: subscription.planDurationDays ?? 0 })
    : "monthly";
  const period = CYCLE_UNIT[cycle === "none" ? "monthly" : cycle];
  // Monthly plans are off sale: they renew while autopay stays on, but cannot be restarted once it is off.
  const isLegacyPlan = isPaid && subscription?.planOnSale === false && cycle === "monthly";

  let statusLabel: string;
  if (isPaid && isActive && willRenew) statusLabel = "Active";
  else if (isPaid && isActive) statusLabel = endDate ? `Ends ${endDate}` : "Ending";
  else if (isPaid) statusLabel = "Inactive";
  else statusLabel = hasSpecialRate ? "Special rate" : "Standard rate";

  let description: string;
  if (isLegacyPlan && willRenew) {
    description = `Your existing monthly plan keeps its current terms while active. New standard paid plans are yearly only.`;
  } else if (isPaid && willRenew) {
    description = hasHigherPlan
      ? "A lower marketplace fee, unlimited product publishing, a verified badge and more AI questions each day."
      : "You're on our top plan, with the lowest fee and every tool unlocked.";
  } else if (isPaid) {
    description =
      paymentMode === "recurring" && isLegacyPlan
        ? `Autopay is off, so you keep this plan until ${endDate ?? "the end of this period"}. New standard paid plans are yearly only.`
        : paymentMode === "recurring"
        ? `Autopay is off. Your plan continues until ${endDate ?? "the end of this period"}.`
        : `Your plan continues until ${endDate ?? "the end of this period"} and does not renew automatically.`;
  } else if (hasTrialRate && !subscription?.hasAccountFeeOverride && endDate) {
    description = `Your base rate is ${formatNumber(baseFee)}% until ${endDate}.`;
  } else if (hasSpecialRate) {
    description = "Your account has individually agreed fee terms. See the rates shown here.";
  } else if (customLimits) {
    description =
      "Sell tests, courses and notes for free. Testkart has set custom publishing limits for your account. A paid plan lowers the fee you pay on every sale.";
  } else {
    const freeCap = (usageQuery.data?.limits ?? PLAN_LIMITS.Free).publish.testSeries;
    description =
      freeCap === null
        ? "Sell tests, courses and notes for free, with no cap on how many you publish. A paid plan lowers the fee you pay on every sale."
        : `Sell tests, courses and notes for free, up to ${freeCap} published of each. A paid plan raises those limits and lowers the fee you pay on every sale.`;
  }

  const showPayNow = isPaid && isActive && !!subscription?.renewalFailed;
  const showRestart = isPaid && isActive && canRestartAutopay && !showPayNow;
  const showCancel = isPaid && isActive && willRenew;

  return (
    <section className={styles.hero} aria-labelledby="current-plan-title">
      <div className={styles.card}>
        <div className={styles.content}>
          <span className={styles.chip}>Your plan</span>

          <div className={styles.titleRow}>
            <h2 id="current-plan-title" className={styles.title}>
              {title}
              <svg className={styles.underline} viewBox="0 0 120 10" preserveAspectRatio="none" aria-hidden>
                <path d="M2 6.5C20 2.5 38 8.5 58 5S98 2 118 5.5" />
              </svg>
            </h2>
            <span className={`${styles.statusPill} ${isPaid && isActive && !willRenew ? styles.statusEnding : ""}`}>
              {statusLabel}
            </span>
          </div>

          <p className={styles.description}>{description}</p>

          {subscription?.renewalFailed && (
            <div className={styles.failureBanner} role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <div>
                <p className={styles.failureBannerTitle}>Your last renewal payment failed</p>
                <p className={styles.failureBannerText}>
                  {subscription.lastFailureMessage ?? "The bank declined the automatic debit."} We'll keep retrying
                  automatically over the next few days, or you can pay now to renew right away.
                  {subscription.platformFeePercentage > subscription.planPlatformFeePercentage && (
                    <>
                      {" "}
                      Until then, you're being charged the standard {formatNumber(subscription.platformFeePercentage)}%
                      platform fee instead of your plan's {formatNumber(subscription.planPlatformFeePercentage)}%.
                    </>
                  )}
                </p>
              </div>
            </div>
          )}

          {isPaid && (
            <dl className={styles.facts}>
              <div className={`${styles.fact} ${styles.factButter}`}>
                <dt>Price</dt>
                <dd>
                  ₹{formatNumber(subscription!.planPrice)}
                  <span className={styles.factUnit}>/{period}</span>
                </dd>
              </div>
              <div className={`${styles.fact} ${styles.factBlue}`}>
                <dt>{willRenew ? "Renews on" : "Ends on"}</dt>
                <dd>{endDate ?? "-"}</dd>
              </div>
              <div className={`${styles.fact} ${styles.factLavender}`}>
                <dt>Payment</dt>
                <dd>
                  {paymentMode === "recurring"
                    ? autopayActive && willRenew
                      ? "Autopay on"
                      : "Autopay off"
                    : "Paid each period"}
                </dd>
              </div>
            </dl>
          )}

          {(hasHigherPlan || showRestart || showPayNow || showCancel) && (
            <div className={styles.actions}>
              {showPayNow && (
                <Button
                  className={styles.primaryCta}
                  onClick={onPayNow}
                  disabled={isStartingPayment}
                >
                  {isStartingPayment ? (
                    <Loader2 size={16} className={styles.spinner} aria-hidden />
                  ) : (
                    <RefreshCw size={16} aria-hidden />
                  )}
                  Pay now
                </Button>
              )}
              {showRestart && (
                <Button
                  className={styles.primaryCta}
                  onClick={onRestartAutopay}
                  disabled={isStartingPayment}
                >
                  {isStartingPayment ? (
                    <Loader2 size={16} className={styles.spinner} aria-hidden />
                  ) : (
                    <RefreshCw size={16} aria-hidden />
                  )}
                  Restart autopay
                </Button>
              )}
              {hasHigherPlan && (
                <Button
                  className={showRestart || showPayNow ? styles.secondaryCta : styles.primaryCta}
                  onClick={onViewPlans}
                >
                  {isPaid ? "Upgrade plan" : "Compare plans"}
                  <ArrowDown size={16} aria-hidden />
                </Button>
              )}
              {showCancel && (
                <Button
                  className={styles.quietCta}
                  onClick={onCancel}
                  disabled={isCancelling}
                >
                  {isCancelling ? "Cancelling..." : "Cancel subscription"}
                </Button>
              )}
            </div>
          )}
        </div>

        {feeQuery.isPending ? <Skeleton style={{ height: "7rem", width: "100%" }} /> : feeQuery.isError ? <div className={styles.feeCard}><p>Could not load your current fee.</p><Button size="sm" variant="outline" onClick={() => feeQuery.refetch()}>Retry</Button></div> : <FeeSplit fee={fee} custom={customRate != null} baseFee={baseFee} branded={branded} />}
      </div>
    </section>
  );
};
