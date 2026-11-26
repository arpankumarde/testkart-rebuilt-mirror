import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "./Badge";
import { DetailSection, type DetailRow } from "./AdminTransactionDetailSheet";
import { getCashfreeOrder } from "../endpoints/admin/payments/cashfree-order_GET.schema";
import { formatDateTime, formatInr } from "../helpers/transactionDisplay";
import styles from "./AdminCashfreeOrderSection.module.css";

const SOURCE_LABELS: Record<string, string> = {
  admin: "By an admin",
  auto: "Automatic",
  live_course: "Live course refund",
  shortfall: "Classes not held",
};

const statusVariant = (status: string | null): "success" | "warning" | "destructive" | "secondary" => {
  const s = (status ?? "").toUpperCase();
  if (s === "SUCCESS" || s.endsWith("MERCHANT_WON")) return "success";
  if (["FAILED", "CANCELLED", "REJECTED"].includes(s) || s.endsWith("MERCHANT_LOST")) return "destructive";
  if (!s) return "secondary";
  return "warning";
};

const humanize = (s: string) => s.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());

/**
 * What Cashfree itself reports for one order: the payment with its fee and payout, refunds,
 * disputes and the webhook messages received. Filled by the reconciliation sync and the webhook.
 */
export const AdminCashfreeOrderSection: React.FC<{ orderId: number }> = ({ orderId }) => {
  const { data, isPending, isError } = useQuery({
    queryKey: ["admin", "cashfree-order", orderId],
    queryFn: () => getCashfreeOrder({ orderId }),
    refetchOnMount: true,
  });

  if (isPending) {
    return <DetailSection title="Cashfree" rows={[["Status", "Loading", { muted: true }]]} />;
  }
  if (isError || !data) {
    return <DetailSection title="Cashfree" rows={[["Status", "Could not load what Cashfree reported", { muted: true }]]} />;
  }

  const payment = data.events.find((e) => e.eventType === "PAYMENT" && e.eventStatus === "SUCCESS");
  const attempts = data.events.filter((e) => e.eventType === "PAYMENT" && e.eventStatus !== "SUCCESS");
  const rows: DetailRow[] = [];

  if (payment) {
    rows.push(
      ["Cashfree payment", payment.cfPaymentId ?? "Not given", { mono: !!payment.cfPaymentId, muted: !payment.cfPaymentId }],
      ["Collected", formatInr(payment.amount)],
      ["Cashfree fee", formatInr(payment.fee)],
      ["Net to us", payment.settlementAmount !== null ? formatInr(payment.settlementAmount) : "Not settled yet", { muted: payment.settlementAmount === null }],
      [
        "Paid to bank",
        payment.settlementUtr ? `${formatDateTime(payment.settlementDate)} (UTR ${payment.settlementUtr})` : "Not yet",
        { muted: !payment.settlementUtr },
      ]
    );
  } else {
    rows.push(["Cashfree payment", "No successful payment in Cashfree's records yet", { muted: true }]);
  }
  if (attempts.length) {
    rows.push([
      "Other attempts",
      attempts.map((a) => `${humanize(a.eventStatus ?? "unknown")} ${formatDateTime(a.eventTime)}`).join(", "),
    ]);
  }

  return (
    <>
      <DetailSection title="Cashfree" rows={rows} />

      {data.refunds.length > 0 && (
        <section className={styles.section}>
          <h3 className={styles.title}>Cashfree refunds</h3>
          <ul className={styles.list}>
            {data.refunds.map((r) => (
              <li key={r.refundId} className={styles.item}>
                <div className={styles.line}>
                  <span className={styles.strong}>{formatInr(r.amount)}</span>
                  <Badge variant={statusVariant(r.status)}>{humanize(r.status)}</Badge>
                </div>
                <span className={styles.muted}>
                  {SOURCE_LABELS[r.source] ?? r.source}
                  {r.createdBy && r.source === "admin" ? ` (${r.createdBy})` : ""}, started {formatDateTime(r.createdAt)}
                  {r.processedAt ? `, done ${formatDateTime(r.processedAt)}` : ""}
                </span>
                {r.statusDescription && <span className={styles.muted}>{r.statusDescription}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.disputes.length > 0 && (
        <section className={styles.section}>
          <h3 className={styles.title}>Disputes</h3>
          <ul className={styles.list}>
            {data.disputes.map((d) => (
              <li key={d.gatewayDisputeId} className={styles.item}>
                <div className={styles.line}>
                  <span className={styles.strong}>
                    {humanize(d.disputeType ?? "Dispute")}
                    {d.amount !== null ? ` ${formatInr(d.amount)}` : ""}
                  </span>
                  <Badge variant={statusVariant(d.status)}>{humanize(d.status ?? "open")}</Badge>
                </div>
                {d.reason && <span className={styles.muted}>{d.reason}</span>}
                {d.respondBy && <span className={styles.strongWarn}>Respond in the Cashfree dashboard by {formatDateTime(d.respondBy)}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.webhooks.length > 0 && (
        <section className={styles.section}>
          <h3 className={styles.title}>Messages from Cashfree</h3>
          <ul className={styles.list}>
            {data.webhooks.map((w, i) => (
              <li key={i} className={styles.item}>
                <div className={styles.line}>
                  <span className={styles.strong}>{w.eventType ? humanize(w.eventType.replace(/_WEBHOOK$/, "")) : "Unknown"}</span>
                  {!w.signatureOk && <Badge variant="destructive">Rejected</Badge>}
                </div>
                <span className={styles.muted}>
                  {formatDateTime(w.receivedAt)}
                  {w.outcome ? `: ${w.outcome}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
};
