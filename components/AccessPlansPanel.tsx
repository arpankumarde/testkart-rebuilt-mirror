import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, Lock, Plus, Trash2 } from "lucide-react";
import { Button } from "./Button";
import { Input } from "./Input";
import { MIN_PRICE } from "../helpers/minimumPrice";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./Select";
import { Skeleton } from "./Skeleton";
import { useAccessPlans, useSaveAccessPlans } from "../helpers/useAccessPlans";
import { accessLengthLabel, MAX_ACCESS_MONTHS, MAX_ACCESS_PLANS } from "../helpers/accessPlans";
import type { InputType } from "../endpoints/teacher/access-plans/save_POST.schema";
import styles from "./AccessPlansPanel.module.css";

interface AccessPlansPanelProps {
  contentType: InputType["contentType"];
  contentId: number | null | undefined;
  /** "card" stands alone with its own border; "inline" sits inside a host card that supplies the padding. */
  variant?: "card" | "inline";
  className?: string;
}

type DraftPlan = { key: number; months: string; price: string; discountPrice: string };

const NO_EXPIRY = "none";
const LENGTH_OPTIONS = [NO_EXPIRY, ...Array.from({ length: MAX_ACCESS_MONTHS }, (_, i) => String(i + 1))];
const monthsOf = (value: string): number | null => (value === NO_EXPIRY ? null : Number(value));
const toField = (months: number | null) => (months === null ? NO_EXPIRY : String(months));
const money = (n: number) => `Rs ${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

let nextKey = 1;

/*
 * Period pricing for a saved test series, course, study note or bundle: how
 * long the item's own price buys, plus up to two more plans with their own
 * length and price (helpers/accessPlans). Saves on Save; changes apply to new
 * purchases only. Locked with an upgrade note when the teacher's plan does
 * not allow access plans and the item has none yet.
 */
export const AccessPlansPanel: React.FC<AccessPlansPanelProps> = ({ contentType, contentId, variant = "card", className }) => {
  const { data, isFetching } = useAccessPlans(contentType, contentId);
  const save = useSaveAccessPlans();
  const [mainLength, setMainLength] = useState(NO_EXPIRY);
  const [extras, setExtras] = useState<DraftPlan[]>([]);
  const rootClass = `${styles.panel} ${variant === "card" ? styles.card : ""} ${className ?? ""}`;

  const baseline = useMemo(
    () =>
      data
        ? JSON.stringify({
            main: toField(data.mainMonths),
            extras: data.extras.map((p) => [toField(p.months), String(p.price), p.discountPrice === null ? "" : String(p.discountPrice)]),
          })
        : "",
    [data]
  );

  useEffect(() => {
    if (!data) return;
    setMainLength(toField(data.mainMonths));
    setExtras(
      data.extras.map((p) => ({
        key: nextKey++,
        months: toField(p.months),
        price: String(p.price),
        discountPrice: p.discountPrice === null ? "" : String(p.discountPrice),
      }))
    );
  }, [data]);

  if (!data) {
    return isFetching ? (
      <div className={rootClass}>
        <Skeleton className={styles.skeleton} />
      </div>
    ) : null;
  }

  const current = JSON.stringify({ main: mainLength, extras: extras.map((p) => [p.months, p.price, p.discountPrice]) });
  const dirty = current !== baseline;
  const usedLengths = [mainLength, ...extras.map((p) => p.months)];
  const duplicate = new Set(usedLengths).size !== usedLengths.length;
  const badPrice = extras.some((p) => {
    const price = Number(p.price);
    const discount = p.discountPrice === "" ? null : Number(p.discountPrice);
    return !(price > 0) || (discount !== null && !(discount > 0 && discount < price));
  });
  const error = duplicate
    ? "Each plan needs its own length."
    : badPrice
      ? "Give each plan a price above 0. A discounted price must be below its price."
      : null;

  const freeItem = data.mainPrice <= 0;

  const firstFreeLength = () => LENGTH_OPTIONS.find((value) => !usedLengths.includes(value)) ?? "1";

  const onSave = () => {
    if (typeof contentId !== "number" || error) return;
    save.mutate({
      contentType,
      contentId,
      mainMonths: monthsOf(mainLength),
      extras: extras.map((p) => ({
        months: monthsOf(p.months),
        price: Number(p.price),
        discountPrice: p.discountPrice === "" ? null : Number(p.discountPrice),
      })),
    });
  };

  const updateExtra = (key: number, patch: Partial<DraftPlan>) =>
    setExtras((list) => list.map((p) => (p.key === key ? { ...p, ...patch } : p)));

  const lengthSelect = (value: string, onChange: (value: string) => void, label: string) => (
    <Select value={value} onValueChange={onChange} disabled={save.isPending}>
      <SelectTrigger className={styles.lengthTrigger} aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {LENGTH_OPTIONS.map((option) => (
          <SelectItem key={option} value={option}>
            {accessLengthLabel(monthsOf(option))}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <section className={rootClass} aria-label="Access period and pricing">
      <div className={styles.head}>
        <CalendarClock size={18} aria-hidden="true" className={styles.headIcon} />
        <span className={styles.legend}>Access period</span>
      </div>

      {freeItem ? (
        <p className={styles.help}>Free items stay open for good. Set a price to sell access for a period.</p>
      ) : !data.canAddPlans ? (
        <div className={styles.locked}>
          <Lock size={16} aria-hidden="true" className={styles.lockedIcon} />
          <p className={styles.lockedText}>
            {data.lockedMessage ??
              "Selling access for a set period, and extra price plans, are available on the Starter plan and above."}{" "}
            Students get lifetime access to this item at its price.
          </p>
          <Button asChild size="sm" variant="outline" className={styles.lockedAction}>
            <Link to="/teacher/subscription">See plans</Link>
          </Button>
        </div>
      ) : (
        <>
          <p className={styles.help}>
            Sell access for a set time, for example 3 months or 6 months, each at its own price. Up to {MAX_ACCESS_PLANS} plans. Each
            plan must meet the minimum price: ₹{MIN_PRICE.test} for tests, notes and bundles, ₹{MIN_PRICE.course} for courses and bundles with a course.
          </p>

          <div className={styles.plans}>
            <div className={styles.planRow}>
              <div className={styles.mainPrice}>
                <span className={styles.fieldLabel}>Your price</span>
                <span className={styles.mainAmount}>{money(data.mainPrice)}</span>
              </div>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Gives access for</span>
                {lengthSelect(mainLength, setMainLength, "Length of the main plan")}
              </label>
              <span className={styles.mainTag}>Main plan</span>
            </div>

            {extras.map((plan, index) => (
              <div key={plan.key} className={styles.planRow}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Price (Rs)</span>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={1}
                    value={plan.price}
                    onChange={(e) => updateExtra(plan.key, { price: e.target.value })}
                    disabled={save.isPending}
                    aria-label={`Price of plan ${index + 2}`}
                  />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Discounted price (optional)</span>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={1}
                    value={plan.discountPrice}
                    onChange={(e) => updateExtra(plan.key, { discountPrice: e.target.value })}
                    disabled={save.isPending}
                    aria-label={`Discounted price of plan ${index + 2}`}
                  />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Gives access for</span>
                  {lengthSelect(plan.months, (value) => updateExtra(plan.key, { months: value }), `Length of plan ${index + 2}`)}
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className={styles.remove}
                  onClick={() => setExtras((list) => list.filter((p) => p.key !== plan.key))}
                  disabled={save.isPending}
                  aria-label={`Remove plan ${index + 2}`}
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            ))}
          </div>

          {error && dirty && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}

          <div className={styles.actions}>
            {extras.length < MAX_ACCESS_PLANS - 1 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setExtras((list) => [...list, { key: nextKey++, months: firstFreeLength(), price: "", discountPrice: "" }])}
                disabled={save.isPending}
              >
                <Plus size={14} aria-hidden="true" />
                Add plan
              </Button>
            )}
            <Button type="button" size="sm" onClick={onSave} disabled={!dirty || !!error || save.isPending}>
              {save.isPending ? "Saving..." : "Save plans"}
            </Button>
          </div>
          <p className={styles.note}>Changes apply to new purchases. Students who already bought keep their end dates.</p>
        </>
      )}
    </section>
  );
};
