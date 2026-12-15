import React, { useState } from "react";
import { Check, Eye, EyeOff, Info, Loader2, Scale, Sparkles, Wallet } from "lucide-react";
import { Skeleton } from "./Skeleton";
import { Switch } from "./Switch";
import { Button } from "./Button";
import { TeacherPlanCompareDialog, type PlanCompareColumn } from "./TeacherPlanCompareDialog";
import { useSubscriptionPlansQuery } from "../helpers/useTeacherSubscription";
import { YEARLY_CATALOGUE, formatYearlyPrice } from "../helpers/yearlyTeacherCatalogue";
import styles from "./TeacherSubscriptionAvailablePlans.module.css";

const PlansSkeleton: React.FC = () => (
  <div className={styles.plansGrid} aria-hidden>
    {[...Array(3)].map((_, i) => (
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

export const TeacherSubscriptionAvailablePlans: React.FC<AvailablePlansProps> = ({
  id, plansQuery, hasActiveSub, currentPlanId, currentPlanName, isInitiatingPayment,
  paymentMode, walletBalance, useWalletBalance, setUseWalletBalance, businessApplication, onSelectPlan,
}) => {
  const [compareOpen, setCompareOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const currentTier = getPlanBaseName(currentPlanName ?? "") ?? "Free";
  const paid = hasActiveSub && currentTier !== "Free";
  const legacyPaid = paid && !plansQuery.data?.some(p => p.id === currentPlanId);
  const offers = YEARLY_CATALOGUE.map(meta => {
    const row = plansQuery.data?.find(p => getPlanBaseName(p.name) === meta.tier && p.catalogVersion === 2);
    const current = row?.id === currentPlanId;
    const lower = paid && PLAN_RANK[meta.tier] < PLAN_RANK[currentTier];
    const disabled = !row || current || lower || isInitiatingPayment;
    const label = current ? "Your current plan" : lower ? "Not an upgrade" : !row ? "Coming soon" : meta.tier === "Free" ? "Start free" : paid ? "Switch to " + meta.tier : "Choose " + meta.tier;
    const select = () => {
      if (row && !disabled) onSelectPlan({ id: row.id, name: row.name, price: Number(row.price), durationDays: row.durationDays });
    };
    return { meta, row, current, lower, disabled, label, select };
  });
  const columns: PlanCompareColumn[] = offers.map(({meta,row,current,disabled,label,select}) => ({
    tier:meta.tier, price:formatYearlyPrice(row?.price ?? meta.price), pricePeriod:meta.price ? "/year" : "forever",
    tag:current ? "Your plan" : meta.tier === "Business" ? "Most popular" : undefined,
    fee: row?.platformFeePercentage ?? meta.fee, isCurrent:current, isFeatured:meta.tier === "Business",
    action:{label,disabled,onClick:select}
  }));
  return (
    <section id={id} className={styles.plansSection} aria-labelledby="plans-title">
      <div className={styles.sectionHead}>
        <div className={styles.sectionIntro}>
          <h2 id="plans-title" className={styles.sectionTitle}>{paid ? "Explore yearly plans" : "Choose your plan"}</h2>
          <p className={styles.sectionLede}>Start free. Grow to your own app. New paid plans are billed yearly.</p>
          {legacyPaid && <p>Your existing paid plan, billing period and benefits stay unchanged unless you choose to switch.</p>}
        </div>
      </div>
      {plansQuery.data && <TeacherPlanCompareDialog open={compareOpen} onOpenChange={setCompareOpen} columns={columns} />}
      {paymentMode === "normal" && walletBalance > 0 && (
        <div className={styles.walletBar}>
          <span className={styles.walletIcon}><Wallet size={18}/></span>
          <div className={styles.walletInfo}><span className={styles.walletLabel}>Available balance</span><span className={styles.walletAmount}>₹{formatInr(walletBalance)}</span></div>
          <label htmlFor="use-wallet" className={styles.walletToggle}>Use it for this plan<Switch id="use-wallet" checked={useWalletBalance} onCheckedChange={setUseWalletBalance}/></label>
        </div>
      )}
      {plansQuery.isPending && <PlansSkeleton/>}
      {plansQuery.isError && !plansQuery.data && <div className={styles.errorBox}><p>We could not load the plans.</p><Button variant="outline" onClick={() => plansQuery.refetch()}>Try again</Button></div>}
      {plansQuery.data && <div className={styles.plansGrid} style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%, 235px),1fr))"}}>
        {offers.map(({meta,row,current,lower,disabled,label,select}) => (
          <article key={meta.tier} className={`${styles.planCard} ${meta.tier === "Business" ? styles.featured : ""} ${current ? styles.current : ""}`}>
            {meta.tier === "Business" && <span className={styles.ribbon}><Sparkles size={14}/> Most popular</span>}
            <div className={styles.planHeader}><h3 className={styles.planName}>{meta.tier}</h3>{current && <span className={styles.tag}>Your plan</span>}</div>
            <p className={styles.planDescription}>{meta.description}</p>
            <div className={styles.priceBlock}><p className={styles.price}>{formatYearlyPrice(row?.price ?? meta.price)}<span className={styles.pricePeriod}>{meta.price ? "/year" : " forever"}</span></p><p className={styles.priceNote}>{meta.price ? "Billed yearly" : "No subscription fee"}</p></div>
            <div className={styles.feeRow}>
              <div className={styles.feeColumn}>
                <span className={styles.feeLabel}>Marketplace fee</span>
                <span className={styles.feeValue}>{row?.platformFeePercentage ?? meta.fee}%</span>
                <span className={styles.feeHint}>Keep ₹{100-(row?.platformFeePercentage ?? meta.fee)}/₹100</span>
              </div>
              <div className={styles.feeColumn}>
                <span className={styles.feeLabel}>Website & app fee</span>
                <span className={styles.feeValue}>{meta.brandedFee === null ? "—" : `${meta.brandedFee}%`}</span>
                <span className={styles.feeHint}>{meta.brandedFee === null ? "Not included" : `Keep ₹${100-meta.brandedFee}/₹100`}</span>
              </div>
            </div>
            <ul className={styles.features}>{meta.features.map(f=><li key={f}><span className={styles.check}><Check size={12}/></span><span>{f}</span></li>)}</ul>
            <Button className={`${styles.planButton} ${meta.tier==="Business"?styles.planButtonPrimary:""}`} disabled={disabled || lower} onClick={select}>{isInitiatingPayment ? "Processing..." : label}</Button>
          </article>
        ))}
      </div>}
      {plansQuery.data && <div className={styles.compareBelow}>
        <button type="button" className={styles.compareBtn} onClick={() => setCompareOpen(true)}><Scale size={16}/> Compare plans</button>
      </div>}
      {businessApplication?.status === "approved" && businessApplication.offer && <p>You also have a previously approved custom Business offer. Contact support if you want to retain that offer.</p>}
      {plansQuery.data && <button type="button" className={styles.termsToggle} aria-expanded={termsOpen} onClick={()=>setTermsOpen(v=>!v)}>{termsOpen?<EyeOff size={16}/>:<Eye size={16}/>} {termsOpen?"Hide plan terms":"View plan terms"}</button>}
      {termsOpen && <div className={styles.note}><Info size={18}/><div><p>Existing paid subscriptions stay on their original plan until they switch, with unlimited product publishing. Free plan product limits apply to new publishing only.</p></div></div>}
    </section>
  );
};
