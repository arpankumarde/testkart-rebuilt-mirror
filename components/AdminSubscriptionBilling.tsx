import React, { useMemo, useState } from "react";
import { AlertCircle, ChevronRight, FileText } from "lucide-react";
import { Button } from "./Button";
import { Skeleton } from "./Skeleton";
import { ConsoleListToolbar } from "./ConsoleListToolbar";
import { ConsoleListEmpty } from "./ConsoleListEmpty";
import { BillingStagePill } from "./AdminBillingStagePill";
import { AdminBillingPersonSheet } from "./AdminBillingPersonSheet";
import { useAdminSubscriptionBilling } from "../helpers/useAdminSubscriptionBilling";
import {
  BillingStageInfo,
  billingCycle,
  billingStage,
  cycleUnit,
  hasLiveAutopay,
  isCurrent,
  formatDay,
  formatRupees,
} from "../helpers/subscriptionBillingStage";
import type { BillingRow } from "../endpoints/admin/subscriptions/billing_GET.schema";
import styles from "./AdminSubscriptionBilling.module.css";

export type BillingFilter = "action" | "due" | "active" | "ended" | "all";

const STAGE_ORDER: Record<string, number> = {
  overdue: 0,
  ready: 1,
  failed: 2,
  charging: 3,
  auto_charge: 4,
  waiting_month: 5,
  notice_sent: 6,
  due_soon: 7,
  on_track: 8,
  trial: 9,
  not_renewing: 10,
  ended: 11,
};

type Item = { row: BillingRow; stage: BillingStageInfo };

const matches = (item: Item, filter: BillingFilter) => {
  switch (filter) {
    case "action":
      return item.stage.needsAction;
    case "due":
      return item.stage.dueSoon;
    case "active":
      return item.stage.stage !== "ended";
    case "ended":
      return item.stage.stage === "ended";
    default:
      return true;
  }
};

const LastPayment: React.FC<{ row: BillingRow }> = ({ row }) => {
  const last = row.lastPayment;
  if (!last) return <span className={styles.secondary}>None yet</span>;
  const label = last.status === "completed" ? "Paid" : last.status === "failed" ? "Failed" : last.status === "pending" ? "Processing" : "Refunded";
  return (
    <div className={styles.stack}>
      <span className={`${styles.value} ${last.status === "failed" ? styles.failedText : ""}`}>
        {label} {formatRupees(last.amount)}
      </span>
      <span className={styles.secondary}>{formatDay(last.date)}</span>
    </div>
  );
};

const Cycle: React.FC<{ row: BillingRow }> = ({ row }) => {
  const now = new Date();
  const cycle = billingCycle(row, now);
  if (!cycle.end) return <span className={styles.secondary}>-</span>;
  const current = isCurrent(row, now);
  const label = !current ? "Ended" : cycle.end < now ? "Was due" : hasLiveAutopay(row) ? "Renews" : "Ends";
  return (
    <div className={styles.cycle}>
      <div className={styles.bar} aria-hidden="true">
        <span
          className={`${styles.barFill} ${!current ? styles.barEnded : cycle.end < now ? styles.barLate : ""}`}
          style={{ width: `${Math.round((current ? cycle.progress : 1) * 100)}%` }}
        />
      </div>
      <span className={styles.secondary}>
        {label} {formatDay(cycle.end)}
      </span>
    </div>
  );
};

export const AdminSubscriptionBilling: React.FC<{
  initialFilter?: BillingFilter;
}> = ({ initialFilter = "active" }) => {
  const { data, isLoading, isError, error, refetch } = useAdminSubscriptionBilling();
  const [filter, setFilter] = useState<BillingFilter>(initialFilter);
  const [search, setSearch] = useState("");
  const [openTeacherId, setOpenTeacherId] = useState<number | null>(null);

  // Most recent activity on a row: its latest payment, or when its current
  // period started if it's never been charged yet. Used so that within each
  // urgency group (see STAGE_ORDER), whoever did something most recently -
  // just subscribed, just renewed, just had a charge attempt - sorts first,
  // rather than whoever happens to expire soonest.
  const recency = (row: BillingRow) => {
    const paymentTime = row.lastPayment?.date ? new Date(row.lastPayment.date).getTime() : 0;
    const startTime = row.startDate ? new Date(row.startDate).getTime() : 0;
    return Math.max(paymentTime, startTime);
  };

  const items = useMemo<Item[]>(() => {
    const now = new Date();
    return (data?.rows ?? [])
      .map((row) => ({ row, stage: billingStage(row, now) }))
      .sort((a, b) => {
        const byStage = STAGE_ORDER[a.stage.stage] - STAGE_ORDER[b.stage.stage];
        if (byStage !== 0) return byStage;
        return recency(b.row) - recency(a.row);
      });
  }, [data]);

  const counts = useMemo(() => {
    const c: Record<BillingFilter, number> = { action: 0, due: 0, active: 0, ended: 0, all: items.length };
    for (const item of items) {
      if (matches(item, "action")) c.action++;
      if (matches(item, "due")) c.due++;
      if (matches(item, "active")) c.active++;
      if (matches(item, "ended")) c.ended++;
    }
    return c;
  }, [items]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(
      (item) =>
        matches(item, filter) &&
        (!q ||
          item.row.teacherName.toLowerCase().includes(q) ||
          (item.row.teacherEmail ?? "").toLowerCase().includes(q))
    );
  }, [items, filter, search]);

  const openRow = openTeacherId !== null ? data?.rows.find((r) => r.teacherId === openTeacherId) ?? null : null;

  const tabs = [
    { value: "action", label: "Needs action", count: counts.action },
    { value: "due", label: "Due soon", count: counts.due },
    { value: "active", label: "Active", count: counts.active },
    { value: "ended", label: "Ended", count: counts.ended },
    { value: "all", label: "All", count: counts.all },
  ];

  const renderBody = () => {
    if (isLoading) {
      return (
        <div className={styles.list}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} style={{ height: "3.5rem", width: "100%" }} />
          ))}
        </div>
      );
    }
    if (isError) {
      return (
        <ConsoleListEmpty
          tone="error"
          icon={<AlertCircle size={24} />}
          title="Could not load subscriptions"
          description={error instanceof Error ? error.message : "Check your connection and try again."}
        >
          <Button variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        </ConsoleListEmpty>
      );
    }
    if (visible.length === 0) {
      return (
        <ConsoleListEmpty
          icon={<FileText size={24} />}
          title={search ? "No one matches this search" : filter === "action" ? "Nothing needs action" : "No one here"}
          description={filter === "action" && !search ? "Every renewal is on track." : "Try another filter."}
        />
      );
    }

    return (
      <>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <colgroup>
              <col />
              <col className={styles.colPlan} />
              <col className={styles.colCycle} />
              <col className={styles.colPaid} />
              <col className={styles.colStatus} />
              <col className={styles.colOpen} />
            </colgroup>
            <thead>
              <tr>
                <th>Teacher</th>
                <th>Plan</th>
                <th>Cycle</th>
                <th>Last payment</th>
                <th>Status</th>
                <th>
                  <span className={styles.srOnly}>Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ row, stage }) => (
                <tr key={row.teacherId} className={styles.row} onClick={() => setOpenTeacherId(row.teacherId)}>
                  <td>
                    <div className={styles.stack}>
                      <button
                        type="button"
                        className={styles.nameButton}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenTeacherId(row.teacherId);
                        }}
                      >
                        {row.teacherName}
                      </button>
                      <span className={styles.secondary} title={row.teacherEmail ?? undefined}>
                        {row.teacherEmail ?? "No email"}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className={styles.stack}>
                      <span className={styles.value} title={row.planName}>{row.planName}</span>
                      <span className={styles.secondary}>
                        {formatRupees(row.chargeAmount)} / {cycleUnit(row.durationDays)}
                      </span>
                    </div>
                  </td>
                  <td>
                    <Cycle row={row} />
                  </td>
                  <td>
                    <LastPayment row={row} />
                  </td>
                  <td>
                    <BillingStagePill info={stage} />
                  </td>
                  <td className={styles.openCell}>
                    <ChevronRight size={16} aria-hidden="true" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={styles.cards}>
          {visible.map(({ row, stage }) => (
            <button key={row.teacherId} type="button" className={styles.card} onClick={() => setOpenTeacherId(row.teacherId)}>
              <div className={styles.cardTop}>
                <div className={styles.stack}>
                  <span className={styles.cardName}>{row.teacherName}</span>
                  <span className={styles.secondary}>
                    {row.planName} {"·"} {formatRupees(row.chargeAmount)} / {cycleUnit(row.durationDays)}
                  </span>
                </div>
                <BillingStagePill info={stage} />
              </div>
              <Cycle row={row} />
              <div className={styles.cardFoot}>
                <span className={styles.secondary}>Last payment</span>
                <LastPayment row={row} />
              </div>
            </button>
          ))}
        </div>
      </>
    );
  };

  return (
    <div className={styles.container}>
      <ConsoleListToolbar
        tabs={tabs}
        value={filter}
        onValueChange={(value) => setFilter(value as BillingFilter)}
        tabsLabel="Filter subscriptions"
        panelId="billing-people"
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Search by name or email",
          label: "Search subscriptions",
        }}
      />

      <div className={styles.results} id="billing-people" role="tabpanel">
        {renderBody()}
      </div>

      <AdminBillingPersonSheet row={openRow} onOpenChange={(open) => !open && setOpenTeacherId(null)} />
    </div>
  );
};
