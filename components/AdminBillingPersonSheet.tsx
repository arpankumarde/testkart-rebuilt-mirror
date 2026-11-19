import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { BellRing, Check, IndianRupee, Zap } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "./Sheet";
import { Button } from "./Button";
import { Input } from "./Input";
import { Textarea } from "./Textarea";
import { Skeleton } from "./Skeleton";
import { ConsoleConfirmDialog } from "./ConsoleConfirmDialog";
import type { BillingRow } from "../endpoints/admin/subscriptions/billing_GET.schema";
import {
  useAdminSubscriptionBillingHistory,
  useBillingCharge,
  useBillingSendNotice,
  useBillingSetAmount,
  useBillingStopAutopay,
  useBillingUpdateNote,
} from "../helpers/useAdminSubscriptionBilling";
import { useAdminCancelSubscription } from "../helpers/useAdminCancelSubscription";
import { useAdminEndTrial } from "../helpers/adminSubscriptionsHooks";
import {
  billingCycle,
  billingStage,
  chargePlan,
  cycleUnit,
  formatDay,
  formatDayTime,
  formatIstDay,
  formatRupees,
  isCurrent,
} from "../helpers/subscriptionBillingStage";
import { BillingStagePill } from "./AdminBillingStagePill";
import styles from "./AdminBillingPersonSheet.module.css";

type Confirm = "notice" | "charge" | "stop" | "cancel" | "endTrial" | null;

const PAYMENT_LABELS: Record<string, string> = {
  completed: "Paid",
  failed: "Failed",
  pending: "Processing",
  refunded: "Refunded",
};

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

export const AdminBillingPersonSheet: React.FC<{
  row: BillingRow | null;
  onOpenChange: (open: boolean) => void;
}> = ({ row, onOpenChange }) => {
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [reason, setReason] = useState("");
  const [showAllPayments, setShowAllPayments] = useState(false);
  const [editing, setEditing] = useState<"amount" | "note" | null>(null);
  const [amountDraft, setAmountDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [feeDraft, setFeeDraft] = useState("");

  const history = useAdminSubscriptionBillingHistory(row?.teacherId ?? null);
  const sendNotice = useBillingSendNotice();
  const charge = useBillingCharge();
  const stopAutopay = useBillingStopAutopay();
  const setAmount = useBillingSetAmount();
  const updateNote = useBillingUpdateNote();
  const cancelSubscription = useAdminCancelSubscription();
  const endTrial = useAdminEndTrial();

  useEffect(() => {
    setConfirm(null);
    setEditing(null);
    setShowAllPayments(false);
  }, [row?.teacherId]);

  if (!row) return null;

  const now = new Date();
  const stage = billingStage(row, now);
  const cycle = billingCycle(row, now);
  const plan = chargePlan(row, now);
  const unit = cycleUnit(row.durationDays);
  const canStopAutopay = row.hasMandate && (row.mandateStatus === "active" || row.mandateStatus === "paused");
  const isActive = isCurrent(row, now);

  const payments = history.data?.payments ?? [];
  const visiblePayments = showAllPayments ? payments : payments.slice(0, 8);
  const periods = history.data?.periods ?? [];

  const closeConfirm = () => {
    setConfirm(null);
    setReason("");
  };

  const runNotice = () =>
    sendNotice.mutate(
      { subscriptionId: row.subscriptionId },
      {
        onSuccess: () => {
          toast.success("Notice sent.");
          closeConfirm();
        },
        onError: (err) => toast.error(errorText(err, "Could not send the notice.")),
      }
    );

  const runCharge = () =>
    charge.mutate(
      { subscriptionId: row.subscriptionId },
      {
        onSuccess: (res) => {
          toast.success(res.chargeStatus === "captured" ? `Charged ${formatRupees(row.chargeAmount)}.` : "Charge sent. PayU is processing it.");
          closeConfirm();
        },
        onError: (err) => {
          toast.error(errorText(err, "The charge did not go through."));
          closeConfirm();
        },
      }
    );

  const runStop = () =>
    stopAutopay.mutate(
      { subscriptionId: row.subscriptionId, reason: reason.trim() || undefined },
      {
        onSuccess: () => {
          toast.success("Autopay stopped.");
          closeConfirm();
        },
        onError: (err) => toast.error(errorText(err, "Could not stop autopay.")),
      }
    );

  const runCancel = () =>
    cancelSubscription.mutate(
      { subscriptionId: row.subscriptionId, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success("Subscription cancelled.");
          closeConfirm();
        },
        onError: (err) => toast.error(errorText(err, "Could not cancel this subscription.")),
      }
    );

  const runEndTrial = () =>
    endTrial.mutate(
      { subscriptionId: row.subscriptionId },
      {
        onSuccess: () => {
          toast.success("Trial ended.");
          closeConfirm();
        },
        onError: (err) => toast.error(errorText(err, "Could not end the trial.")),
      }
    );

  const amountValue = parseFloat(amountDraft);
  const amountError =
    amountDraft === ""
      ? null
      : isNaN(amountValue) || amountValue < 1
        ? "Enter at least ₹1."
        : amountValue > row.planPrice
          ? `Cannot be more than the plan price, ${formatRupees(row.planPrice)}.`
          : row.mandateMaxAmount !== null && amountValue > row.mandateMaxAmount
            ? `Autopay allows up to ${formatRupees(row.mandateMaxAmount)}.`
            : null;

  const saveAmount = (reset: boolean) => {
    const discount = reset ? null : Math.round((row.planPrice - amountValue) * 100) / 100;
    setAmount.mutate(
      {
        subscriptionId: row.subscriptionId,
        promoDuration: discount && discount > 0 ? "every_month" : null,
        promoDiscountAmount: discount && discount > 0 ? discount : null,
      },
      {
        onSuccess: () => {
          toast.success("Renewal amount saved.");
          setEditing(null);
        },
        onError: (err) => toast.error(errorText(err, "Could not save the amount.")),
      }
    );
  };

  const feeValue = feeDraft === "" ? null : parseFloat(feeDraft);
  const feeError = feeValue !== null && (isNaN(feeValue) || feeValue < 0 || feeValue > 100) ? "Use 0 to 100." : null;

  const saveNote = () =>
    updateNote.mutate(
      {
        subscriptionId: row.subscriptionId,
        adminNote: noteDraft.trim() === "" ? null : noteDraft.trim(),
        platformFeeOverride: feeValue,
      },
      {
        onSuccess: () => {
          toast.success("Saved.");
          setEditing(null);
        },
        onError: (err) => toast.error(errorText(err, "Could not save.")),
      }
    );

  const renderCollect = () => {
    if (!isActive || row.isAdminTrial) return null;
    if (plan.kind === "month_used") {
      return (
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Collect payment</h3>
          <p className={styles.heldTitle}>
            {plan.byFailure ? "This month's autopay try is used" : "Already paid for this autopay month"}
          </p>
          <p className={styles.muted}>
            Autopay allows one debit a month. Notice goes out {formatIstDay(plan.noticeDay)}, charge on{" "}
            {formatIstDay(plan.openDay)}.
          </p>
        </section>
      );
    }
    if (plan.kind === "blocked") {
      return (
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Collect payment</h3>
          <p className={styles.muted}>{plan.reason}</p>
        </section>
      );
    }

    const noticeDone = plan.kind === "wait" || plan.kind === "charge" || plan.kind === "charging";
    const autoDay = plan.kind === "charging" ? null : plan.autoChargeDay;

    return (
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Collect payment</h3>
        <ol className={styles.steps}>
          <li className={`${styles.step} ${noticeDone ? styles.stepDone : styles.stepCurrent}`}>
            <span className={styles.stepMark} aria-hidden="true">
              {noticeDone ? <Check size={14} /> : "1"}
            </span>
            <div className={styles.stepBody}>
              <span className={styles.stepTitle}>Notify the bank</span>
              {plan.kind === "send_notice" && (
                <>
                  <span className={styles.stepHint}>Required 48 hours before any charge.</span>
                  <Button size="sm" onClick={() => setConfirm("notice")} className={styles.stepButton}>
                    <BellRing size={16} /> Send notice
                  </Button>
                </>
              )}
              {plan.kind === "wait" && <span className={styles.stepHint}>Sent {formatDayTime(plan.sentAt)}</span>}
              {(plan.kind === "charge" || plan.kind === "charging") && (
                <span className={styles.stepHint}>Sent {formatDayTime(row.preDebitSentAt)}</span>
              )}
            </div>
          </li>
          <li className={`${styles.step} ${noticeDone ? styles.stepCurrent : ""}`}>
            <span className={styles.stepMark} aria-hidden="true">2</span>
            <div className={styles.stepBody}>
              <span className={styles.stepTitle}>Charge {formatRupees(row.chargeAmount)}</span>
              {plan.kind === "charging" && <span className={styles.stepHint}>PayU is processing the charge.</span>}
              {plan.kind === "charge" && (
                <span className={styles.stepHint}>
                  {autoDay ? `Charges itself on ${formatIstDay(autoDay)}, or charge now.` : "Ready now."}
                </span>
              )}
              {(plan.kind === "send_notice" || plan.kind === "wait") && (
                <span className={styles.stepHint}>
                  Opens {formatDayTime(plan.chargeOpensAt)}
                  {autoDay ? `. Charges itself on ${formatIstDay(autoDay)}.` : "."}
                </span>
              )}
              {plan.kind !== "charging" && (
                <Button
                  size="sm"
                  variant={plan.kind === "charge" ? "primary" : "outline"}
                  disabled={plan.kind !== "charge"}
                  onClick={() => setConfirm("charge")}
                  className={styles.stepButton}
                >
                  <Zap size={16} /> Charge now
                </Button>
              )}
            </div>
          </li>
        </ol>
      </section>
    );
  };

  return (
    <>
      <Sheet open={!!row} onOpenChange={onOpenChange}>
        <SheetContent className={styles.sheet}>
          <SheetHeader className={styles.header}>
            <div className={styles.titleRow}>
              <SheetTitle className={styles.title}>{row.teacherName}</SheetTitle>
              <BillingStagePill info={stage} />
            </div>
            <SheetDescription className={styles.subtitle}>{row.teacherEmail ?? "No email"}</SheetDescription>
          </SheetHeader>

          <div className={styles.body}>
            <section className={styles.section}>
              <div className={styles.planLine}>
                <span className={styles.planName}>{row.planName}</span>
                <span className={styles.planPrice}>
                  {formatRupees(row.chargeAmount)} / {unit}
                  {row.chargeAmount < row.planPrice && <s className={styles.strike}>{formatRupees(row.planPrice)}</s>}
                </span>
              </div>
              {cycle.end && (
                <>
                  <div
                    className={styles.bar}
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={cycle.totalDays}
                    aria-valuenow={cycle.dayOf}
                    aria-label="Billing cycle"
                  >
                    <span className={styles.barFill} style={{ width: `${Math.round(cycle.progress * 100)}%` }} />
                  </div>
                  <div className={styles.cycleDates}>
                    <span>{formatDay(cycle.start)}</span>
                    <span>
                      {!isActive
                        ? "Ended"
                        : cycle.end < now
                          ? stage.label
                          : `Day ${cycle.dayOf} of ${cycle.totalDays}`}
                    </span>
                    <span>{formatDay(cycle.end)}</span>
                  </div>
                </>
              )}
              <dl className={styles.facts}>
                <div>
                  <dt>Autopay</dt>
                  <dd>
                    {row.isAdminTrial
                      ? "Trial"
                      : !row.hasMandate
                        ? "Not set up"
                        : row.mandateStatus === "active" && row.autoRenew
                          ? "On"
                          : row.mandateStatus === "paused"
                            ? "Paused"
                            : "Off"}
                  </dd>
                </div>
                <div>
                  <dt>Paid so far</dt>
                  <dd>
                    {formatRupees(row.paidTotal)} <span className={styles.muted}>({row.paidCount})</span>
                  </dd>
                </div>
                {row.promoCode && (
                  <div>
                    <dt>Promo</dt>
                    <dd>{row.promoCode}</dd>
                  </div>
                )}
              </dl>
            </section>

            {renderCollect()}

            <section className={styles.section}>
              <h3 className={styles.sectionTitle}>Payments</h3>
              {history.isLoading ? (
                <div className={styles.paymentList}>
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton key={i} style={{ height: "2.25rem", width: "100%" }} />
                  ))}
                </div>
              ) : history.isError ? (
                <p className={styles.muted}>
                  Could not load payments.{" "}
                  <Button variant="ghost" size="sm" onClick={() => history.refetch()}>
                    Try again
                  </Button>
                </p>
              ) : payments.length === 0 ? (
                <p className={styles.muted}>No payments yet.</p>
              ) : (
                <>
                  <ul className={styles.paymentList}>
                    {visiblePayments.map((p) => (
                      <li key={p.id} className={styles.payment}>
                        <div className={styles.paymentMain}>
                          <span className={styles.paymentDate}>{formatDay(p.date)}</span>
                          <span className={styles.paymentPlan}>
                            {p.planName}
                            {p.byAdmin ? " · by admin" : ""}
                          </span>
                          {p.error && (
                            <span className={styles.paymentError} title={p.error}>
                              {p.error}
                            </span>
                          )}
                        </div>
                        <span className={styles.paymentAmount}>{formatRupees(p.amount)}</span>
                        <span className={`${styles.paymentStatus} ${styles[`pay_${p.status}`] ?? ""}`}>
                          {PAYMENT_LABELS[p.status] ?? p.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {payments.length > visiblePayments.length && (
                    <Button variant="ghost" size="sm" onClick={() => setShowAllPayments(true)}>
                      Show all {payments.length}
                    </Button>
                  )}
                </>
              )}
              {periods.length > 1 && (
                <details className={styles.periods}>
                  <summary>Plan history ({periods.length})</summary>
                  <ul>
                    {periods.map((p) => (
                      <li key={p.subscriptionId}>
                        <span>{p.planName}</span>
                        <span className={styles.muted}>
                          {formatDay(p.startDate)} - {formatDay(p.endDate)} {"·"} {p.paymentMethod === "admin_trial" ? "trial" : p.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>

            <section className={styles.section}>
              <h3 className={styles.sectionTitle}>Settings</h3>

              {row.hasMandate && isActive && !row.isAdminTrial && (
                <div className={styles.settingRow}>
                  <div className={styles.settingText}>
                    <span className={styles.settingLabel}>Renewal amount</span>
                    <span className={styles.settingValue}>
                      {formatRupees(row.chargeAmount)}
                      {row.chargeAmount < row.planPrice ? " (discounted)" : ""}
                    </span>
                  </div>
                  {editing !== "amount" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setAmountDraft(String(row.chargeAmount));
                        setEditing("amount");
                      }}
                    >
                      Change
                    </Button>
                  )}
                </div>
              )}
              {editing === "amount" && (
                <div className={styles.editBox}>
                  <label className={styles.editLabel} htmlFor="billing-amount">
                    Charge on every renewal
                  </label>
                  <div className={styles.amountInput}>
                    <IndianRupee size={16} aria-hidden="true" />
                    <Input
                      id="billing-amount"
                      type="number"
                      min="1"
                      step="1"
                      value={amountDraft}
                      onChange={(e) => setAmountDraft(e.target.value)}
                    />
                  </div>
                  {amountError && <p className={styles.fieldError}>{amountError}</p>}
                  <div className={styles.editActions}>
                    {row.chargeAmount < row.planPrice && (
                      <Button variant="ghost" size="sm" disabled={setAmount.isPending} onClick={() => saveAmount(true)}>
                        Back to {formatRupees(row.planPrice)}
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      disabled={setAmount.isPending || amountDraft === "" || !!amountError}
                      onClick={() => saveAmount(amountValue >= row.planPrice)}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              )}

              <div className={styles.settingRow}>
                <div className={styles.settingText}>
                  <span className={styles.settingLabel}>Team note</span>
                  <span className={styles.settingValue}>
                    {row.adminNote || <span className={styles.muted}>None</span>}
                    {row.platformFeeOverride !== null && (
                      <span className={styles.muted}> {"·"} fee {row.platformFeeOverride}%</span>
                    )}
                  </span>
                </div>
                {editing !== "note" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setNoteDraft(row.adminNote ?? "");
                      setFeeDraft(row.platformFeeOverride !== null ? String(row.platformFeeOverride) : "");
                      setEditing("note");
                    }}
                  >
                    Edit
                  </Button>
                )}
              </div>
              {editing === "note" && (
                <div className={styles.editBox}>
                  <label className={styles.editLabel} htmlFor="billing-note">
                    Note (only the team sees this)
                  </label>
                  <Textarea id="billing-note" rows={3} value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} />
                  <label className={styles.editLabel} htmlFor="billing-fee">
                    Platform fee % (blank uses the plan's fee)
                  </label>
                  <Input
                    id="billing-fee"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={feeDraft}
                    onChange={(e) => setFeeDraft(e.target.value)}
                  />
                  {feeError && <p className={styles.fieldError}>{feeError}</p>}
                  <div className={styles.editActions}>
                    <Button variant="outline" size="sm" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                    <Button size="sm" disabled={updateNote.isPending || !!feeError} onClick={saveNote}>
                      Save
                    </Button>
                  </div>
                </div>
              )}

              {(canStopAutopay || isActive) && (
                <div className={styles.dangerRow}>
                  {row.isAdminTrial && isActive && (
                    <Button variant="outline" size="sm" onClick={() => setConfirm("endTrial")}>
                      End trial
                    </Button>
                  )}
                  {canStopAutopay && (
                    <Button variant="outline" size="sm" className={styles.dangerButton} onClick={() => setConfirm("stop")}>
                      Stop autopay
                    </Button>
                  )}
                  {isActive && !row.isAdminTrial && (
                    <Button variant="outline" size="sm" className={styles.dangerButton} onClick={() => setConfirm("cancel")}>
                      Cancel subscription
                    </Button>
                  )}
                </div>
              )}
            </section>
          </div>
        </SheetContent>
      </Sheet>

      <ConsoleConfirmDialog
        open={confirm === "notice"}
        onOpenChange={(open) => !open && closeConfirm()}
        icon={<BellRing size={20} />}
        title="Send the payment notice?"
        description={
          plan.kind === "send_notice"
            ? `Tells ${row.teacherName}'s bank that ${formatRupees(row.chargeAmount)} will be charged. Nothing is charged now. ${
                plan.autoChargeDay
                  ? `It charges itself on ${formatIstDay(plan.autoChargeDay)}, or you can charge from ${formatDayTime(plan.chargeOpensAt)}.`
                  : `You can charge from ${formatDayTime(plan.chargeOpensAt)}.`
              }`
            : undefined
        }
        confirmLabel="Send notice"
        pendingLabel="Sending..."
        isPending={sendNotice.isPending}
        onConfirm={runNotice}
      />

      <ConsoleConfirmDialog
        open={confirm === "charge"}
        onOpenChange={(open) => !open && closeConfirm()}
        icon={<Zap size={20} />}
        title={`Charge ${formatRupees(row.chargeAmount)} now?`}
        description={`Takes ${formatRupees(row.chargeAmount)} from ${row.teacherName}'s autopay and extends ${row.planName} by one ${unit}.`}
        confirmLabel={`Charge ${formatRupees(row.chargeAmount)}`}
        pendingLabel="Charging..."
        isPending={charge.isPending}
        onConfirm={runCharge}
      />

      <ConsoleConfirmDialog
        open={confirm === "stop"}
        onOpenChange={(open) => !open && closeConfirm()}
        tone="destructive"
        title="Stop autopay?"
        description={`${row.teacherName} keeps the plan until ${formatDay(row.endDate)}, then it does not renew. This cannot be undone; they would need to set up autopay again.`}
        confirmLabel="Stop autopay"
        pendingLabel="Stopping..."
        isPending={stopAutopay.isPending}
        onConfirm={runStop}
        note={{
          label: "Reason",
          value: reason,
          onChange: setReason,
          placeholder: "Teacher asked to stop",
          hint: "Optional. Saved to the team note.",
        }}
      />

      <ConsoleConfirmDialog
        open={confirm === "cancel"}
        onOpenChange={(open) => !open && closeConfirm()}
        tone="destructive"
        title="Cancel this subscription?"
        description={`${row.teacherName} moves to the free plan now, autopay stops and the higher platform fee applies.`}
        confirmLabel="Cancel subscription"
        pendingLabel="Cancelling..."
        cancelLabel="Keep it"
        isPending={cancelSubscription.isPending}
        onConfirm={runCancel}
        note={{
          label: "Reason",
          value: reason,
          onChange: setReason,
          placeholder: "Moved to an annual plan",
          hint: "Optional. Only the team sees this.",
        }}
      />

      <ConsoleConfirmDialog
        open={confirm === "endTrial"}
        onOpenChange={(open) => !open && closeConfirm()}
        tone="destructive"
        title="End this trial now?"
        description={`${row.teacherName} goes back to their normal plan and fee straight away.`}
        confirmLabel="End trial"
        pendingLabel="Ending..."
        cancelLabel="Keep it running"
        isPending={endTrial.isPending}
        onConfirm={runEndTrial}
      />
    </>
  );
};
