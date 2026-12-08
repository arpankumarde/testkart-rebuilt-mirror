import React from "react";
import { Check, Minus, Scale } from "lucide-react";
import { Dialog, DialogClose } from "./Dialog";
import { ConsoleDialogBody, ConsoleDialogContent, ConsoleDialogFooter, ConsoleDialogHeader } from "./ConsoleDialog";
import { Button } from "./Button";
import { teacherConsoleClass } from "./TeacherConsoleTheme";
import { PLAN_LIMITS, type PlanTier } from "../helpers/planLimits";
import type { SellableCycle } from "../helpers/subscriptionCycle";
import styles from "./TeacherPlanCompareDialog.module.css";

export type PlanCompareColumn = {
  tier: PlanTier;
  /* Monthly headline, e.g. "₹299 a month", "Free" or "Custom". */
  price: string;
  priceNote?: string;
  /* null when the fee is set per institute and not known yet. */
  fee: number | null;
  isCurrent: boolean;
};

type Cell = boolean | string | { text: string; note?: string };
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
      { label: "Study notes and PDFs", value: (c) => upTo(limits(c).publish.studyNote) },
      { label: "Bundles", value: (c) => upTo(limits(c).publish.bundle) },
      { label: "Live tests and live courses", value: everyPlan },
      { label: "Bulk question upload", value: everyPlan },
    ],
  },
  {
    title: "Selling and growth",
    rows: [
      { label: "Verified teacher badge", value: (c) => limits(c).verifiedBadge },
      { label: "Active promo codes", value: (c) => amount(limits(c).activePromoCodes) },
      { label: "Sponsored students", hint: "Every month", value: (c) => amount(limits(c).sponsorshipsPerMonth) },
      { label: "Time-limited price plans", value: (c) => limits(c).expiryPlans },
      { label: "Sales and student analytics", value: everyPlan },
    ],
  },
  {
    title: "Your brand",
    rows: [
      { label: "Custom domain for your page", value: (c) => limits(c).customDomain },
      { label: "Your own branded mobile app", value: (c) => limits(c).brandedApp },
    ],
  },
  {
    title: "AI and tools",
    rows: [
      { label: "AI-generated questions", hint: "Every day", value: (c) => amount(limits(c).aiQuestionsPerDay) },
      { label: "MCP access for your AI tools", value: everyPlan },
    ],
  },
  {
    title: "Support",
    rows: [
      { label: "Support", value: (c) => limits(c).support },
      { label: "Pricing and billing set for your institute", value: (c) => c.tier === "Business" },
    ],
  },
];

const TIER_PILL: Record<PlanTier, string> = {
  Free: styles.pillFree,
  Starter: styles.pillStarter,
  Individual: styles.pillIndividual,
  Business: styles.pillBusiness,
};

const ValueCell = ({ value }: { value: Cell }) => {
  if (value === true) {
    return (
      <>
        <Check size={17} strokeWidth={2.5} className={styles.yes} aria-hidden />
        <span className={styles.srOnly}>Included</span>
      </>
    );
  }
  if (value === false) {
    return (
      <>
        <Minus size={15} strokeWidth={2} className={styles.no} aria-hidden />
        <span className={styles.srOnly}>Not included</span>
      </>
    );
  }
  if (typeof value === "string") return <span className={styles.text}>{value}</span>;
  return (
    <>
      <span className={styles.text}>{value.text}</span>
      {value.note && <span className={styles.note}>{value.note}</span>}
    </>
  );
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
        { label: "Price", hint: `Per month, billed ${cycle}`, value: (c) => ({ text: c.price, note: c.priceNote }) },
        { label: "Platform fee", hint: "On every sale", value: (c) => feeText(c.fee) },
        { label: "You keep", hint: "From every ₹100 sold", value: (c) => keepText(c.fee) },
      ],
    },
    ...FEATURE_GROUPS,
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ConsoleDialogContent size="xl" className={`${teacherConsoleClass} ${styles.dialog}`}>
        <ConsoleDialogHeader
          icon={<Scale size={20} />}
          title="Compare plans"
          description="What each plan includes, side by side. Higher plans raise your limits and lower your fee."
        />
        <ConsoleDialogBody className={styles.body}>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <caption className={styles.srOnly}>Teacher plans compared feature by feature</caption>
              <colgroup>
                <col className={styles.featureCol} />
                {columns.map((column) => (
                  <col key={column.tier} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th scope="col" className={styles.cornerCell}>
                    Feature
                  </th>
                  {columns.map((column) => (
                    <th key={column.tier} scope="col" className={styles.planHead}>
                      <span className={`${styles.pill} ${TIER_PILL[column.tier]}`}>{column.tier}</span>
                      {column.isCurrent && <span className={styles.yourPlan}>Your plan</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              {groups.map((group) => (
                <tbody key={group.title}>
                  <tr className={styles.groupRow}>
                    <th scope="colgroup" colSpan={columns.length + 1}>
                      <span className={styles.groupTitle}>{group.title}</span>
                    </th>
                  </tr>
                  {group.rows.map((row) => (
                    <tr key={row.label} className={styles.row}>
                      <th scope="row" className={styles.featureCell}>
                        <span className={styles.featureLabel}>{row.label}</span>
                        {row.hint && <span className={styles.featureHint}>{row.hint}</span>}
                      </th>
                      {columns.map((column) => (
                        <td key={column.tier} className={styles.valueCell}>
                          <ValueCell value={row.value(column)} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        </ConsoleDialogBody>
        <ConsoleDialogFooter className={styles.footer}>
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
          <DialogClose asChild>
            <Button variant="outline" className={styles.closeBtn}>
              Close
            </Button>
          </DialogClose>
        </ConsoleDialogFooter>
      </ConsoleDialogContent>
    </Dialog>
  );
};
