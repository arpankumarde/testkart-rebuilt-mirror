import React from "react";
import { Check, Scale, X } from "lucide-react";
import { Dialog } from "./Dialog";
import { ConsoleDialogBody, ConsoleDialogContent, ConsoleDialogHeader } from "./ConsoleDialog";
import { Button } from "./Button";
import { teacherConsoleClass } from "./TeacherConsoleTheme";
import { PLAN_LIMITS, type PlanTier } from "../helpers/planLimits";
import type { SellableCycle } from "../helpers/subscriptionCycle";
import styles from "./TeacherPlanCompareDialog.module.css";

export type PlanCompareAction = { label: string; onClick?: () => void; disabled?: boolean };

export type PlanCompareColumn = {
  tier: PlanTier;
  tag?: string;
  /* Monthly headline, e.g. "₹299", "₹0" or "Custom". */
  price: string;
  pricePeriod?: string;
  priceNote?: string;
  /* Shows priceNote in the offer colour (first month price). */
  hasOffer?: boolean;
  /* null when the fee is set per institute and not known yet. */
  fee: number | null;
  isCurrent: boolean;
  isFeatured: boolean;
  action: PlanCompareAction;
};

type Cell = boolean | string | { pill: string };
type Row = { label: string; hint?: string; value: (column: PlanCompareColumn) => Cell };
type Group = { title: string; rows: Row[] };

const formatNumber = (n: number) => n.toLocaleString("en-IN");
const upTo = (n: number | null): Cell => (n === null ? "Unlimited" : `Up to ${formatNumber(n)}`);
const amount = (n: number | null): Cell => (n === null ? "Unlimited" : n === 0 ? false : formatNumber(n));
const everyPlan = () => true;
const limits = (column: PlanCompareColumn) => PLAN_LIMITS[column.tier];

const FEATURE_GROUPS: Group[] = [
  {
    title: "Publishing",
    rows: [
      { label: "Test series", hint: "Live tests count here", value: (c) => upTo(limits(c).publish.testSeries) },
      { label: "Courses", hint: "Live courses count here", value: (c) => upTo(limits(c).publish.course) },
      { label: "Study notes and PDFs", hint: "Published at a time", value: (c) => upTo(limits(c).publish.studyNote) },
      { label: "Bundles", hint: "Published at a time", value: (c) => upTo(limits(c).publish.bundle) },
      { label: "Study note thumbnails", hint: "A cover image on your notes", value: (c) => limits(c).noteThumbnails },
      { label: "Live tests and live courses", hint: "Run them on schedule", value: everyPlan },
      { label: "Bulk question upload", hint: "From Word or Excel", value: everyPlan },
    ],
  },
  {
    title: "Selling and growth",
    rows: [
      { label: "Verified teacher badge", hint: "Shown on your page", value: (c) => limits(c).verifiedBadge },
      { label: "Active promo codes", hint: "Running at the same time", value: (c) => amount(limits(c).activePromoCodes) },
      { label: "Sponsored students", hint: "Teacher pays the applicable platform fee", value: (c) => amount(limits(c).sponsorshipsPerMonth) },
      { label: "Time-limited price plans", hint: "Sell access for a set period", value: (c) => limits(c).expiryPlans },
      { label: "Sales and student analytics", value: everyPlan },
    ],
  },
  {
    title: "Your brand",
    rows: [
      { label: "Custom domain", hint: "For your teacher page", value: (c) => limits(c).customDomain },
      { label: "Branded mobile app", hint: "Your own app for students", value: (c) => limits(c).brandedApp },
    ],
  },
  {
    title: "AI and tools",
    rows: [
      { label: "AI-generated questions", hint: "Every day", value: (c) => amount(limits(c).aiQuestionsPerDay) },
      { label: "MCP access", hint: "Use Testkart from your AI tools", value: everyPlan },
    ],
  },
  {
    title: "Support",
    rows: [
      { label: "Support", hint: "How you reach our team", value: (c) => ({ pill: limits(c).support }) },
      { label: "Custom pricing and billing", hint: "Set for your institute", value: (c) => c.tier === "Business" },
    ],
  },
];

const TIER_TAG: Record<PlanTier, string> = {
  Free: styles.tagFree,
  Starter: styles.tagStarter,
  Individual: styles.tagIndividual,
  Business: styles.tagBusiness,
};

/* compact: the phone grid has no room for "Included" / "Not included", so the chip stands alone. */
const ValueCell = ({ value, compact = false }: { value: Cell; compact?: boolean }) => {
  if (value === true) {
    return (
      <span className={styles.status}>
        <span className={`${styles.chip} ${styles.chipYes}`} aria-hidden>
          <Check size={13} strokeWidth={3} />
        </span>
        <span className={compact ? styles.srOnly : styles.statusText}>Included</span>
      </span>
    );
  }
  if (value === false) {
    return (
      <span className={styles.status}>
        <span className={`${styles.chip} ${styles.chipNo}`} aria-hidden>
          <X size={12} strokeWidth={3} />
        </span>
        <span className={compact ? styles.srOnly : `${styles.statusText} ${styles.statusOff}`}>Not included</span>
      </span>
    );
  }
  if (typeof value === "string") return <span className={styles.value}>{value}</span>;
  return <span className={styles.valuePill}>{value.pill}</span>;
};

interface TeacherPlanCompareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  columns: PlanCompareColumn[];
  cycle: SellableCycle;
  onCycleChange: (cycle: SellableCycle) => void;
}

export const TeacherPlanCompareDialog = ({
  open,
  onOpenChange,
  columns,
  cycle,
  onCycleChange,
}: TeacherPlanCompareDialogProps) => {
  const feeText = (fee: number | null) => (fee === null ? "Set for you" : `${formatNumber(fee)}%`);
  const keepText = (fee: number | null) =>
    fee === null ? "Set for you" : `₹${formatNumber(Math.round((100 - fee) * 100) / 100)}`;

  const groups: Group[] = [
    {
      title: "Price and fees",
      rows: [
        { label: "Platform fee", hint: "Taken on every sale", value: (c) => feeText(c.fee) },
        { label: "You keep", hint: "From every ₹100 sold", value: (c) => keepText(c.fee) },
      ],
    },
    ...FEATURE_GROUPS,
  ];

  const columnClass = (column: PlanCompareColumn) =>
    column.isCurrent ? styles.colCurrent : column.isFeatured ? styles.colFeatured : "";

  const runAction = (action: PlanCompareAction) => {
    onOpenChange(false);
    action.onClick?.();
  };

  const renderPlanCard = (column: PlanCompareColumn, role?: string) => (
    <div key={column.tier} role={role} className={`${styles.planCard} ${columnClass(column)}`}>
      <div className={styles.planTop}>
        <span className={styles.planName}>{column.tier}</span>
        {column.tag && <span className={`${styles.tag} ${TIER_TAG[column.tier]}`}>{column.tag}</span>}
      </div>
      <span className={styles.price}>
        {column.price}
        {column.pricePeriod && <span className={styles.pricePeriod}>{column.pricePeriod}</span>}
      </span>
      {column.priceNote && (
        <span className={`${styles.priceNote} ${column.hasOffer ? styles.priceNoteOffer : ""}`}>{column.priceNote}</span>
      )}
      <Button
        className={`${styles.planButton} ${column.isFeatured ? styles.planButtonPrimary : ""}`}
        disabled={column.action.disabled || !column.action.onClick}
        onClick={() => runAction(column.action)}
      >
        {column.action.label}
      </Button>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ConsoleDialogContent size="xl" className={`${teacherConsoleClass} ${styles.dialog}`}>
        <ConsoleDialogHeader
          icon={<Scale size={20} />}
          title="Compare plans"
          description="What each plan includes, side by side. Higher plans raise your limits and lower your fee."
        />
        <ConsoleDialogBody className={styles.body}>
          <div className={styles.toolbar}>
            <p className={styles.toolbarNote}>
              Prices are per month, billed {cycle === "yearly" ? "once a year" : "every quarter"}.
            </p>
            <div className={styles.billingToggle} role="group" aria-label="Billing period">
              <button
                type="button"
                aria-pressed={cycle === "quarterly"}
                className={styles.toggleBtn}
                onClick={() => onCycleChange("quarterly")}
              >
                Quarterly
              </button>
              <button
                type="button"
                aria-pressed={cycle === "yearly"}
                className={styles.toggleBtn}
                onClick={() => onCycleChange("yearly")}
              >
                Yearly <span className={styles.saveBadge}>2 months free</span>
              </button>
            </div>
          </div>

          <div className={styles.scroller}>
            <div
              className={styles.matrix}
              role="table"
              aria-label="Teacher plans compared feature by feature"
              style={{ "--plan-count": columns.length } as React.CSSProperties}
            >
              <div role="rowgroup" className={styles.headGroup}>
                <div role="row" className={styles.row}>
                  <div role="columnheader" className={styles.cornerCard}>
                    <span className={styles.cornerTitle}>Features</span>
                    <span className={styles.cornerText}>Compare what each plan unlocks at a glance.</span>
                  </div>
                  {columns.map((column) => renderPlanCard(column, "columnheader"))}
                </div>
              </div>

              {groups.map((group) => (
                <div key={group.title} role="rowgroup" className={styles.group}>
                  <div role="row" className={styles.bandRow}>
                    <span role="columnheader" aria-colspan={columns.length + 1} className={styles.band}>
                      {group.title}
                    </span>
                  </div>
                  {group.rows.map((row) => (
                    <div key={row.label} role="row" className={`${styles.row} ${styles.featureRow}`}>
                      <div role="rowheader" className={`${styles.cell} ${styles.featureCell}`}>
                        <span className={styles.featureLabel}>{row.label}</span>
                        {row.hint && <span className={styles.featureHint}>{row.hint}</span>}
                      </div>
                      {columns.map((column) => (
                        <div
                          key={column.tier}
                          role="cell"
                          className={`${styles.cell} ${styles.valueCell} ${columnClass(column)}`}
                        >
                          <ValueCell value={row.value(column)} />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              ))}
            </div>

            <div className={styles.phone} style={{ "--plan-count": columns.length } as React.CSSProperties}>
              <div className={styles.phoneHead} aria-hidden>
                {columns.map((column) => (
                  <div key={column.tier} className={`${styles.phoneHeadCell} ${columnClass(column)}`}>
                    <span className={styles.phoneHeadName}>{column.tier}</span>
                    <span className={styles.phoneHeadPrice}>
                      {column.price}
                      {column.pricePeriod === "/month" && <span className={styles.phoneHeadPeriod}>/mo</span>}
                    </span>
                    {column.isCurrent && <span className={styles.phoneHeadYours}>Yours</span>}
                  </div>
                ))}
              </div>

              {groups.map((group) => (
                <section key={group.title} className={styles.phoneGroup} aria-label={group.title}>
                  <h3 className={styles.phoneGroupTitle}>{group.title}</h3>
                  <ul className={styles.phoneList}>
                    {group.rows.map((row) => (
                      <li key={row.label} className={styles.phoneRow}>
                        <span className={styles.phoneLabel}>
                          <span className={styles.featureLabel}>{row.label}</span>
                          {row.hint && <span className={styles.featureHint}>{row.hint}</span>}
                        </span>
                        <span className={styles.phoneValues}>
                          {columns.map((column) => (
                            <span key={column.tier} className={`${styles.phoneValue} ${columnClass(column)}`}>
                              <span className={styles.srOnly}>{column.tier}: </span>
                              <ValueCell value={row.value(column)} compact />
                            </span>
                          ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}

              <section className={styles.phoneGroup} aria-label="Choose a plan">
                <h3 className={styles.phoneGroupTitle}>Choose a plan</h3>
                <div className={styles.phoneCards}>{columns.map((column) => renderPlanCard(column))}</div>
              </section>
            </div>
          </div>
        </ConsoleDialogBody>
      </ConsoleDialogContent>
    </Dialog>
  );
};

