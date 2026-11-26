import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, ChevronDown, Loader2, RefreshCw } from "lucide-react";
import { Button } from "./Button";
import { Badge } from "./Badge";
import { getCashfreeRecon } from "../endpoints/admin/payments/cashfree-recon_GET.schema";
import { postCashfreeReconSync } from "../endpoints/admin/payments/cashfree-recon-sync_POST.schema";
import { postReconcileOrder } from "../endpoints/admin/orders/reconcile_POST.schema";
import type { ReconIssueKind } from "../helpers/cashfreeRecon";
import { formatDateTime, formatInr } from "../helpers/transactionDisplay";
import styles from "./AdminCashfreeCheck.module.css";

export const CASHFREE_RECON_QUERY_KEY = ["admin", "cashfree-recon"];

const ISSUE_LABELS: Record<ReconIssueKind, string> = {
  paid_not_completed: "Paid, not completed",
  amount_mismatch: "Amount differs",
  missing_at_cashfree: "Missing at Cashfree",
  refund_outside_testkart: "Refund from dashboard",
  refund_not_final: "Refund not done",
  dispute: "Dispute",
  stuck_pending: "Stuck pending",
  unlinked_event: "No matching order",
};

const RECHECKABLE: ReconIssueKind[] = ["paid_not_completed", "stuck_pending"];

/**
 * The Cashfree line above the student payments list. Cashfree's own records are compared with
 * our orders every 6 hours; this shows when that last ran and anything that did not line up.
 */
export const AdminCashfreeCheck: React.FC = () => {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data, isPending, isError } = useQuery({
    queryKey: CASHFREE_RECON_QUERY_KEY,
    queryFn: () => getCashfreeRecon(),
    refetchOnMount: true,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: CASHFREE_RECON_QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
  };

  const sync = useMutation({
    mutationFn: () => postCashfreeReconSync({ days: 30 }),
    onSuccess: (r) => {
      if (r.error) toast.error(`Cashfree check failed: ${r.error}`);
      else toast.success(r.ordersHealed ? `Checked with Cashfree and fixed ${r.ordersHealed} orders.` : "Checked with Cashfree.");
      refresh();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Cashfree check failed."),
  });

  const recheck = useMutation({
    mutationFn: (orderId: number) => postReconcileOrder({ orderId }),
    onSuccess: (r) => {
      toast.message(r.message);
      refresh();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not re-check the order."),
  });

  if (isPending || isError || !data) return null;

  const { issues, lastRun } = data;
  const checked = lastRun
    ? `Checked ${formatDateTime(lastRun.startedAt)}${lastRun.error ? ", last check failed" : ""}`
    : "Not checked yet";

  return (
    <section className={`${styles.strip} ${issues.length ? styles.attention : ""}`} aria-label="Cashfree check">
      <div className={styles.head}>
        {issues.length ? (
          <button type="button" className={styles.toggle} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            <AlertTriangle size={16} className={styles.warnIcon} aria-hidden="true" />
            <span className={styles.title}>
              Cashfree: {issues.length} {issues.length === 1 ? "item needs" : "items need"} attention
            </span>
            <ChevronDown size={16} className={open ? styles.chevronOpen : styles.chevron} aria-hidden="true" />
          </button>
        ) : (
          <span className={styles.ok}>
            <CheckCircle2 size={16} aria-hidden="true" />
            <span className={styles.title}>Cashfree: every payment, refund and payout matches</span>
          </span>
        )}
        <span className={styles.muted}>
          {checked}
          {data.env !== "production" ? " (sandbox)" : ""}
        </span>
        <Button variant="outline" size="sm" onClick={() => sync.mutate()} disabled={sync.isPending}>
          {sync.isPending ? <Loader2 size={14} className={styles.spin} /> : <RefreshCw size={14} />}
          Check now
        </Button>
      </div>

      {open && issues.length > 0 && (
        <ul className={styles.list}>
          {issues.map((issue, i) => (
            <li key={`${issue.kind}-${issue.orderId ?? issue.gatewayOrderId}-${i}`} className={styles.item}>
              <div className={styles.itemMain}>
                <div className={styles.itemTop}>
                  <Badge variant={issue.kind === "dispute" || issue.kind === "paid_not_completed" ? "destructive" : "warning"}>
                    {ISSUE_LABELS[issue.kind] ?? issue.kind}
                  </Badge>
                  {issue.orderId ? <span className={styles.strong}>Order #{issue.orderId}</span> : null}
                  {issue.amount && <span className={styles.strong}>{formatInr(Number(issue.amount))}</span>}
                  {issue.at && <span className={styles.muted}>{formatDateTime(issue.at)}</span>}
                </div>
                <p className={styles.detail}>{issue.detail}</p>
                {!issue.orderId && issue.gatewayOrderId && <p className={styles.mono}>{issue.gatewayOrderId}</p>}
              </div>
              {issue.orderId && RECHECKABLE.includes(issue.kind) && (
                <Button variant="outline" size="sm" onClick={() => recheck.mutate(issue.orderId as number)} disabled={recheck.isPending}>
                  {recheck.isPending && recheck.variables === issue.orderId ? <Loader2 size={14} className={styles.spin} /> : <RefreshCw size={14} />}
                  Re-check
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
