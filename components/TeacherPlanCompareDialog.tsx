import React from "react";
import { Dialog } from "./Dialog";
import { ConsoleDialogBody, ConsoleDialogContent, ConsoleDialogHeader } from "./ConsoleDialog";
import { teacherConsoleClass } from "./TeacherConsoleTheme";
import { type PlanTier } from "../helpers/planLimits";
import { YEARLY_CATALOGUE, priceComparisonRows } from "../helpers/yearlyTeacherCatalogue";
import styles from "./TeacherPlanCompareDialog.module.css";

export type PlanCompareAction = { label: string; onClick?: () => void; disabled?: boolean };
export type PlanCompareColumn = {
  tier: PlanTier;
  price: string;
  pricePeriod?: string;
  fee: number | null;
  isCurrent: boolean;
  isFeatured: boolean;
  tag?: string;
  action: PlanCompareAction;
};

const plain = (value: string) => value === "Included" ? "Yes" : value === "—" ? "No" : value;
const formatRupees = (value: number) => "₹" + (Math.round(value * 100) / 100).toLocaleString("en-IN");

/** Compact native table, reused by the admin and teacher views. */
export const CompactTeacherPlanComparison = ({ columns }: { columns: PlanCompareColumn[] }) => {
  const cells = columns.flatMap(c => {
    const meta = YEARLY_CATALOGUE.find(p => p.tier === c.tier);
    return meta ? [{column:c,meta}] : [];
  });
  return (
    <div className={styles.comparison}>
      <div className={styles.tableWrap}>
        <table className={styles.table} aria-label="Compare Testkart yearly subscription plans">
          <colgroup><col className={styles.featureCol}/>{cells.map(({column})=><col key={column.tier}/>)}</colgroup>
          <thead><tr><th scope="col">Feature</th>{cells.map(({column})=><th scope="col" key={column.tier}>{column.tier}{column.isCurrent && <span className={styles.current}>Current</span>}</th>)}</tr></thead>
          <tbody>
            <tr><th scope="row">Price / year</th>{cells.map(({column})=><td key={column.tier}>{column.price}</td>)}</tr>
            {priceComparisonRows.map(row => <tr key={row.label}>
              <th scope="row">{row.label}</th>
              {cells.map(({column,meta}) => {
                const value = row.label === "Marketplace fee" ? (column.fee === null ? "—" : column.fee + "%") : row.label === "You keep on every ₹100" ? (column.fee === null ? "—" : formatRupees(100-column.fee)) : row.value(meta);
                return <td key={column.tier}>{value === "—" && (row.label.includes("fee") || row.label.includes("You keep")) ? "—" : plain(value)}</td>;
              })}
            </tr>)}
          </tbody>
        </table>
      </div>
      <p className={styles.note}>Existing paid subscriptions retain their original terms and include unlimited product publishing.</p>
    </div>
  );
};

export const TeacherPlanCompareDialog = ({open,onOpenChange,columns}: {open:boolean;onOpenChange:(open:boolean)=>void;columns:PlanCompareColumn[]}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <ConsoleDialogContent size="lg" className={`${teacherConsoleClass} ${styles.dialog}`}>
      <ConsoleDialogHeader title="Compare plans" description="Yearly plans"/>
      <ConsoleDialogBody className={styles.body}>
        <CompactTeacherPlanComparison columns={columns}/>
      </ConsoleDialogBody>
    </ConsoleDialogContent>
  </Dialog>
);
