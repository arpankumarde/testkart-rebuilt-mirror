import React, { useState } from "react";
import { CalendarClock } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "./Button";
import { useAddToCartMutation } from "../helpers/useCartQuery";
import {
  selectedPlan,
  useChosenAccessPlan,
  useItemAccessPlans,
} from "../helpers/useItemAccessPlans";
import {
  accessLengthLabel,
  accessPlanDiscount,
  accessPlanPrice,
  formatAccessDate,
  type AccessPlan,
  type AccessPlanKind,
} from "../helpers/accessPlans";
import styles from "./AccessPlanPicker.module.css";

const inr = (value: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(value);

const planKey = (plan: AccessPlan) => (plan.id === null ? "main" : String(plan.id));

interface PlanCardsProps {
  kind: AccessPlanKind;
  id: number;
  plans: AccessPlan[];
}

const PlanCards: React.FC<PlanCardsProps> = ({ kind, id, plans }) => {
  const [chosenId, setChosen] = useChosenAccessPlan(kind, id);
  const current = selectedPlan(plans, chosenId);
  const name = `access-plan-${kind}-${id}`;

  return (
    <div className={styles.cards} role="radiogroup" aria-label="Access period">
      {plans.map((plan) => {
        const price = accessPlanPrice(plan);
        const discounted = accessPlanDiscount(plan) !== null;
        const checked = current !== null && planKey(current) === planKey(plan);
        return (
          <label key={planKey(plan)} className={`${styles.card} ${checked ? styles.cardChecked : ""}`}>
            <input
              type="radio"
              name={name}
              className={styles.radio}
              checked={checked}
              onChange={() => setChosen(plan.id)}
            />
            <span className={styles.length}>{accessLengthLabel(plan.months)}</span>
            <span className={styles.prices}>
              <span className={styles.price}>{inr(price)}</span>
              {discounted && <span className={styles.listPrice}>{inr(plan.price)}</span>}
            </span>
          </label>
        );
      })}
    </div>
  );
};

interface AccessPlanPickerProps {
  kind: AccessPlanKind;
  id: number;
  className?: string;
}

/**
 * The access periods a student can buy, shown above the buy buttons. With one
 * plan it only notes a time limit; with more it shows choice cards whose pick
 * every buy button on the page uses.
 */
export const AccessPlanPicker: React.FC<AccessPlanPickerProps> = ({ kind, id, className }) => {
  const { data } = useItemAccessPlans(kind, id);
  if (!data) return null;
  const { plans, access } = data;
  const ended = access.owned && !access.active && access.expiresAt;
  const single = plans.length === 1 ? plans[0] : null;
  if (!ended && plans.length === 0) return null;
  if (!ended && single && single.months === null) return null;

  return (
    <div className={`${styles.picker} ${className ?? ""}`}>
      {ended && (
        <p className={styles.ended}>
          Your access ended on {formatAccessDate(access.expiresAt as Date)}. Buy again to continue.
        </p>
      )}
      {plans.length > 1 ? (
        <>
          <p className={styles.heading}>Choose your access period</p>
          <PlanCards kind={kind} id={id} plans={plans} />
        </>
      ) : single && single.months !== null ? (
        <p className={styles.note}>
          <CalendarClock size={15} aria-hidden="true" />
          Access for {accessLengthLabel(single.months)}
        </p>
      ) : null}
    </div>
  );
};

interface AccessUntilProps {
  kind: AccessPlanKind;
  id: number;
  className?: string;
  /** Bundles renew through their own checkout; other items go through the cart. */
  onRenew?: (planId: number | null) => void;
  renewPending?: boolean;
}

const CART_FIELD = { mock_test: "mockTestId", course: "courseId", digital_product: "digitalProductId" } as const;

/** For a student with time-limited access: when it ends, and a way to extend it. */
export const AccessUntil: React.FC<AccessUntilProps> = ({ kind, id, className, onRenew, renewPending }) => {
  const navigate = useNavigate();
  const { data } = useItemAccessPlans(kind, id);
  const [chosenId] = useChosenAccessPlan(kind, id);
  const [open, setOpen] = useState(false);
  const addToCart = useAddToCartMutation();

  if (!data || !data.access.active || data.access.lifetime || !data.access.expiresAt) return null;
  const plans = data.plans;
  const plan = selectedPlan(plans, chosenId);

  const extend = async () => {
    if (!plan) return;
    if (onRenew) {
      onRenew(plan.id);
      return;
    }
    if (kind === "course_bundle") return;
    try {
      await addToCart.mutateAsync({ [CART_FIELD[kind]]: id, accessPlanId: plan.id });
      navigate("/cart");
    } catch {
      // The mutation shows the error.
    }
  };

  const pending = renewPending || addToCart.isPending;

  return (
    <div className={`${styles.until} ${className ?? ""}`}>
      <p className={styles.untilLine}>
        <CalendarClock size={15} aria-hidden="true" />
        <span>
          Access until <strong>{formatAccessDate(data.access.expiresAt)}</strong>
        </span>
        {plans.length > 0 && !open && (
          <button type="button" className={styles.extendLink} onClick={() => setOpen(true)}>
            Extend
          </button>
        )}
      </p>
      {open && plan && (
        <div className={styles.extendBox}>
          {plans.length > 1 ? (
            <PlanCards kind={kind} id={id} plans={plans} />
          ) : (
            <p className={styles.note}>
              {accessLengthLabel(plan.months)} for {inr(accessPlanPrice(plan))}
            </p>
          )}
          <p className={styles.help}>The new period starts when your current access ends.</p>
          <div className={styles.extendActions}>
            <Button size="sm" onClick={extend} disabled={pending}>
              {pending ? "Please wait..." : "Extend access"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
