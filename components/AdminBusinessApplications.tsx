import React, { useState } from "react";
import {
  useAdminBusinessApplicationsQuery,
  useUpdateBusinessApplicationMutation,
} from "../helpers/useBusinessApplication";
import type { AdminBusinessApplication } from "../endpoints/admin/business-applications/list_GET.schema";
import { PUBLISH_KINDS, PUBLISH_KIND_NOUNS } from "../helpers/planLimits";
import { Button } from "./Button";
import { Badge } from "./Badge";
import { Input } from "./Input";
import { Textarea } from "./Textarea";
import { Skeleton } from "./Skeleton";
import { Dialog } from "./Dialog";
import { ConsoleDialogContent, ConsoleDialogHeader, ConsoleDialogBody, ConsoleDialogFooter } from "./ConsoleDialog";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectItem } from "./Select";
import styles from "./AdminSubscriptionPlansManager.module.css";
import own from "./AdminBusinessApplications.module.css";

const inr = (n: number) => `₹${(Math.round(n * 100) / 100).toLocaleString("en-IN")}`;
const date = (d: Date | string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

const STATUS_BADGE: Record<AdminBusinessApplication["status"], { label: string; variant: "default" | "secondary" | "success" | "warning" }> = {
  pending: { label: "New", variant: "warning" },
  contacted: { label: "Contacted", variant: "default" },
  approved: { label: "Approved", variant: "success" },
  rejected: { label: "Rejected", variant: "secondary" },
};

/** Teachers asking for the Business plan, with their account snapshot, and the form to price and approve it. */
export const AdminBusinessApplications: React.FC = () => {
  const { data, isFetching } = useAdminBusinessApplicationsQuery();
  const update = useUpdateBusinessApplicationMutation();
  const [approving, setApproving] = useState<AdminBusinessApplication | null>(null);

  const list = data?.applications ?? [];

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        <div>
          <h2 className={styles.panelTitle}>Business applications</h2>
          <p className={styles.panelDescription}>
            Teachers who applied from their dashboard. Approving creates their own Business plan; they pay it from Fees &amp; billing.
          </p>
        </div>
      </div>

      {isFetching && !data ? (
        <div className={own.list}>
          {[0, 1].map((i) => (
            <Skeleton key={i} style={{ height: "9rem", width: "100%" }} />
          ))}
        </div>
      ) : list.length === 0 ? (
        <p className={styles.emptyState}>No Business applications yet.</p>
      ) : (
        <div className={own.list}>
          {list.map((app) => {
            const s = app.snapshot;
            const badge = STATUS_BADGE[app.status];
            const open = app.status === "pending" || app.status === "contacted";
            return (
              <article key={app.id} className={styles.card}>
                <div className={styles.cardHeader}>
                  <div className={styles.stack}>
                    <span className={styles.primaryLine}>
                      <span className={styles.truncate}>{s.teacher.academyName || app.teacherName || `Teacher ${app.teacherId}`}</span>
                      <Badge variant={badge.variant} className={styles.flag}>{badge.label}</Badge>
                      {app.planActive && <Badge variant="success" className={styles.flag}>Paid</Badge>}
                    </span>
                    <span className={styles.secondaryLine}>
                      {app.teacherName} · {app.teacherEmail ?? "no email"} · {s.teacher.mobileNumber ?? "no phone"} · ID {app.teacherId}
                    </span>
                  </div>
                  <span className={styles.secondaryLine}>Applied {date(app.createdAt)}</span>
                </div>

                <dl className={styles.cardStats}>
                  <div className={styles.cardStat}><dt>Current plan</dt><dd>{s.currentPlan}</dd></div>
                  <div className={styles.cardStat}><dt>Sales, 12 months</dt><dd>{inr(s.salesLast12Months.gross)}</dd></div>
                  <div className={styles.cardStat}><dt>Orders</dt><dd>{s.salesLast12Months.orders}</dd></div>
                  <div className={styles.cardStat}><dt>Buyers</dt><dd>{s.salesLast12Months.buyers}</dd></div>
                  {PUBLISH_KINDS.map((kind) => (
                    <div key={kind} className={styles.cardStat}>
                      <dt>{PUBLISH_KIND_NOUNS[kind].many.replace(/^./, (c) => c.toUpperCase())}</dt>
                      <dd>{s.usage.published[kind]}</dd>
                    </div>
                  ))}
                  <div className={styles.cardStat}><dt>Institute type</dt><dd>{s.teacher.instituteType ?? "-"}</dd></div>
                  <div className={styles.cardStat}><dt>Verified</dt><dd>{s.teacher.isVerified ? "Yes" : "No"}</dd></div>
                </dl>

                {app.note && <p className={own.note}><strong>Teacher's note:</strong> {app.note}</p>}
                {app.adminNote && <p className={own.note}><strong>Admin note:</strong> {app.adminNote}</p>}
                {app.plan && (
                  <p className={own.note}>
                    <strong>Offer:</strong> {inr(app.plan.price)} per {app.plan.billingCycle === "yearly" ? "year" : "quarter"},{" "}
                    {app.plan.platformFeePercentage}% fee{app.planActive ? " - paid and running" : " - waiting for the teacher to pay"}
                  </p>
                )}

                {app.status !== "rejected" && (
                  <div className={own.actions}>
                    {app.status === "pending" && (
                      <Button variant="outline" size="sm" disabled={update.isPending} onClick={() => update.mutate({ action: "contacted", id: app.id })}>
                        Mark contacted
                      </Button>
                    )}
                    {(open || (app.status === "approved" && !app.planActive)) && (
                      <Button size="sm" disabled={update.isPending} onClick={() => setApproving(app)}>
                        {app.status === "approved" ? "Change offer" : "Approve and set price"}
                      </Button>
                    )}
                    {(open || (app.status === "approved" && !app.planActive)) && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={update.isPending}
                        onClick={() => {
                          if (window.confirm("Reject this application? The teacher can apply again later.")) {
                            update.mutate({ action: "reject", id: app.id });
                          }
                        }}
                      >
                        Reject
                      </Button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ApproveDialog app={approving} onClose={() => setApproving(null)} />
    </div>
  );
};

const ApproveDialog: React.FC<{ app: AdminBusinessApplication | null; onClose: () => void }> = ({ app, onClose }) => {
  const update = useUpdateBusinessApplicationMutation();
  const [price, setPrice] = useState("");
  const [cycle, setCycle] = useState<"quarterly" | "yearly">("quarterly");
  const [fee, setFee] = useState("10");
  const [note, setNote] = useState("");

  React.useEffect(() => {
    if (!app) return;
    setPrice(app.plan ? String(app.plan.price) : "");
    setCycle(app.plan?.billingCycle === "yearly" ? "yearly" : "quarterly");
    setFee(app.plan ? String(app.plan.platformFeePercentage) : "10");
    setNote(app.adminNote ?? "");
  }, [app]);

  const priceNum = Number(price);
  const feeNum = Number(fee);
  const valid = priceNum > 0 && feeNum >= 0 && feeNum <= 100 && fee.trim() !== "";

  return (
    <Dialog open={!!app} onOpenChange={(o) => !o && !update.isPending && onClose()}>
      <ConsoleDialogContent>
        <ConsoleDialogHeader
          title="Approve Business plan"
          description="Creates a plan only this teacher can buy. They see the price on Fees & billing and pay through the normal checkout and autopay."
        />
        <ConsoleDialogBody>
          <div className={styles.formRow}>
            <label className={`${styles.flex1} ${own.field}`}>
              <span>Price (₹ per period)</span>
              <Input type="number" min="1" step="1" value={price} onChange={(e) => setPrice(e.target.value)} />
            </label>
            <label className={`${styles.flex1} ${own.field}`}>
              <span>Billing period</span>
              <Select value={cycle} onValueChange={(v) => setCycle(v as "quarterly" | "yearly")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="quarterly">Quarterly (90 days)</SelectItem>
                    <SelectItem value="yearly">Yearly (365 days)</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </label>
            <label className={`${styles.flex1} ${own.field}`}>
              <span>Platform fee (%)</span>
              <Input type="number" min="0" max="100" step="0.5" value={fee} onChange={(e) => setFee(e.target.value)} />
            </label>
          </div>
          {priceNum > 15000 && (
            <p className={own.note}>Above ₹15,000, UPI autopay is not available; the teacher will need a card or net banking.</p>
          )}
          <label className={own.field}>
            <span>Admin note (internal)</span>
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </ConsoleDialogBody>
        <ConsoleDialogFooter>
          <Button variant="outline" onClick={onClose} disabled={update.isPending}>Cancel</Button>
          <Button
            disabled={!valid || update.isPending || !app}
            onClick={() =>
              app &&
              update.mutate(
                { action: "approve", id: app.id, price: priceNum, billingCycle: cycle, platformFeePercentage: feeNum, adminNote: note || undefined },
                { onSuccess: onClose }
              )
            }
          >
            {update.isPending ? "Saving..." : "Approve"}
          </Button>
        </ConsoleDialogFooter>
      </ConsoleDialogContent>
    </Dialog>
  );
};