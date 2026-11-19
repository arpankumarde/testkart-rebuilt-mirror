import type { BillingRow } from "../endpoints/admin/subscriptions/billing_GET.schema";
import {
  NOTICE_LEAD_DAYS,
  NOTICE_MIN_LEAD_MS,
  addDaysToDay,
  istDay,
  istDayStart,
  noticeDebitDate,
  noticeLeadRefusal,
} from "./renewalNoticeSchedule";

const DAY_MS = 24 * 60 * 60 * 1000;

export type BillingStage =
  | "overdue"
  | "ready"
  | "failed"
  | "charging"
  | "auto_charge"
  | "waiting_month"
  | "notice_sent"
  | "due_soon"
  | "on_track"
  | "not_renewing"
  | "trial"
  | "ended";

export type BillingTone = "danger" | "attention" | "info" | "good" | "neutral";

export type BillingStageInfo = {
  stage: BillingStage;
  label: string;
  tone: BillingTone;
  needsAction: boolean;
  dueSoon: boolean;
};

/* Autopay can be charged only on an active subscription with an active mandate. */
export const hasLiveAutopay = (row: BillingRow) =>
  row.status === "active" && row.hasMandate && row.mandateStatus === "active" && row.autoRenew && !row.isAdminTrial;

/*
 * Still the teacher's plan: active and inside its period, or past it with live
 * autopay, which the renewal job keeps retrying for 30 days.
 */
export const isCurrent = (row: BillingRow, now: Date = new Date()) =>
  row.status === "active" && (!row.endDate || new Date(row.endDate) >= now || hasLiveAutopay(row));

const daysUntil = (date: Date | null, now: Date) =>
  date ? Math.ceil((new Date(date).getTime() - now.getTime()) / DAY_MS) : null;

/*
 * The day the daily run will charge instead, when the renewal falls in a mandate
 * month whose debit is already used (helpers/mandateDebitMonths). A notice already
 * out for such a day is dropped on its debit day and a new one sent the next morning.
 */
const heldForMandateMonth = (row: BillingRow, now: Date): string | null => {
  const openDay = row.nextOpenDebitDay;
  if (!openDay) return null;
  if (row.preDebitSentAt) {
    const noticeDay = noticeDebitDate(row.preDebitSentAt);
    if (noticeDay >= openDay) return null;
    const retryDay = addDaysToDay(noticeDay, NOTICE_LEAD_DAYS + 1);
    return retryDay > openDay ? retryDay : openDay;
  }
  if (noticeDebitDate(now) >= openDay) return null;
  return !row.nextChargeDate || new Date(row.nextChargeDate) < istDayStart(openDay) ? openDay : null;
};

/*
 * A stale notice (named for a day inside an already-used mandate month) will never
 * be honoured by PayU, but that doesn't mean the renewal has to wait for the daily
 * run's slow retry: a brand-new notice sent right now may already land on a day the
 * mandate's monthly window allows. When it would, treat the old notice as void
 * instead of quoting its stale fallback date.
 */
const canSendFreshNotice = (row: BillingRow, now: Date): boolean =>
  !!row.nextOpenDebitDay && noticeDebitDate(now) >= row.nextOpenDebitDay;

/* The IST day the renewal job will charge on this notice, when the renewal is due by then. */
const autoChargeDayFor = (row: BillingRow, sentAt: Date) => {
  const debitDay = noticeDebitDate(sentAt);
  const dueBy = istDayStart(addDaysToDay(debitDay, 1));
  return row.autoRenew && row.nextChargeDate && new Date(row.nextChargeDate) < dueBy ? debitDay : null;
};

export function billingStage(row: BillingRow, now: Date = new Date()): BillingStageInfo {
  const info = (stage: BillingStage, label: string, tone: BillingTone, needsAction = false, dueSoon = false) => ({
    stage,
    label,
    tone,
    needsAction,
    dueSoon,
  });

  if (!isCurrent(row, now)) return info("ended", "Ended", "neutral");
  if (row.isAdminTrial) return info("trial", "Trial", "info");
  if (!hasLiveAutopay(row)) return info("not_renewing", "Won't renew", "neutral");
  if (row.chargePending) return info("charging", "Charging", "info", false, true);

  const heldUntil = heldForMandateMonth(row, now);
  if (heldUntil) {
    if (row.preDebitSentAt && canSendFreshNotice(row, now)) {
      return info("ready", "Notice needed", "attention", true, true);
    }
    const day = formatShortDay(istDayStart(heldUntil));
    const soon = (istDayStart(heldUntil).getTime() - now.getTime()) / DAY_MS <= 7;
    return row.monthUsedByFailure
      ? info("waiting_month", `Retry ${day}`, "attention", false, soon)
      : info("waiting_month", `Renews ${day}`, "info", false, soon);
  }

  if (row.preDebitSentAt) {
    const sentAt = new Date(row.preDebitSentAt);
    const autoDay = autoChargeDayFor(row, sentAt);
    if (autoDay && istDay(now) <= autoDay) {
      return info("auto_charge", `Charges ${formatShortDay(istDayStart(autoDay))}`, "info", false, true);
    }
    return noticeLeadRefusal(sentAt, now)
      ? info("notice_sent", "Notice sent", "info", false, true)
      : info("ready", "Ready to charge", "attention", true, true);
  }

  if (row.nextChargeDate && new Date(row.nextChargeDate) < now) {
    const late = Math.max(1, Math.floor((now.getTime() - new Date(row.nextChargeDate).getTime()) / DAY_MS));
    return info("overdue", `Overdue ${late}d`, "danger", true, true);
  }
  if (row.lastPayment?.status === "failed") return info("failed", "Last charge failed", "danger", true);
  const days = daysUntil(row.nextChargeDate, now);
  if (days !== null && days <= 7) {
    return info("due_soon", days <= 0 ? "Renews today" : `Renews in ${days}d`, "attention", false, true);
  }
  return info("on_track", "On track", "good");
}

export type BillingCycle = {
  start: Date | null;
  end: Date | null;
  progress: number;
  dayOf: number;
  totalDays: number;
};

/* The current billing period: renewals push endDate out by one plan duration each time. */
export function billingCycle(row: BillingRow, now: Date = new Date()): BillingCycle {
  const end = row.endDate ? new Date(row.endDate) : null;
  const started = row.startDate ? new Date(row.startDate) : null;
  if (!end) {
    return { start: started, end: null, progress: 0, dayOf: 0, totalDays: row.durationDays };
  }
  const periodStart = new Date(end.getTime() - row.durationDays * DAY_MS);
  const start = started && started > periodStart ? started : periodStart;
  const total = Math.max(1, end.getTime() - start.getTime());
  const totalDays = Math.max(1, Math.round(total / DAY_MS));
  return {
    start,
    end,
    progress: Math.min(1, Math.max(0, (now.getTime() - start.getTime()) / total)),
    dayOf: Math.min(totalDays, Math.max(0, Math.ceil((now.getTime() - start.getTime()) / DAY_MS))),
    totalDays,
  };
}

export type ChargePlan =
  | { kind: "blocked"; reason: string }
  | { kind: "charging" }
  | { kind: "month_used"; openDay: string; noticeDay: string; byFailure: boolean }
  | { kind: "send_notice"; chargeOpensAt: Date; autoChargeDay: string | null }
  | { kind: "wait"; sentAt: Date; chargeOpensAt: Date; autoChargeDay: string | null }
  | { kind: "charge"; autoChargeDay: string | null };

/*
 * What the admin can do next to collect. PayU needs a pre-debit notice 48 hours
 * before any autopay charge; the daily renewal job charges on the notice's
 * debit day only when the renewal is due by then.
 */
export function chargePlan(row: BillingRow, now: Date = new Date()): ChargePlan {
  if (!isCurrent(row, now)) return { kind: "blocked", reason: "This subscription has ended." };
  if (row.isAdminTrial) return { kind: "blocked", reason: "Trials are not charged." };
  if (!row.hasMandate) return { kind: "blocked", reason: "No autopay. The teacher renews by paying themselves." };
  if (row.mandateStatus !== "active") {
    return {
      kind: "blocked",
      reason: row.mandateStatus === "paused" ? "The teacher paused autopay in their bank app." : "Autopay is stopped.",
    };
  }
  if (row.chargePending) return { kind: "charging" };

  const heldUntil = heldForMandateMonth(row, now);
  if (heldUntil) {
    if (row.preDebitSentAt && canSendFreshNotice(row, now)) {
      return {
        kind: "send_notice",
        chargeOpensAt: new Date(now.getTime() + NOTICE_MIN_LEAD_MS),
        autoChargeDay: autoChargeDayFor(row, now),
      };
    }
    return {
      kind: "month_used",
      openDay: heldUntil,
      noticeDay: addDaysToDay(heldUntil, -NOTICE_LEAD_DAYS),
      byFailure: row.monthUsedByFailure,
    };
  }

  if (!row.preDebitSentAt) {
    return {
      kind: "send_notice",
      chargeOpensAt: new Date(now.getTime() + NOTICE_MIN_LEAD_MS),
      autoChargeDay: autoChargeDayFor(row, now),
    };
  }
  const sentAt = new Date(row.preDebitSentAt);
  const autoDay = autoChargeDayFor(row, sentAt);
  const autoChargeDay = autoDay && istDay(now) <= autoDay ? autoDay : null;
  if (noticeLeadRefusal(sentAt, now)) {
    return { kind: "wait", sentAt, chargeOpensAt: new Date(sentAt.getTime() + NOTICE_MIN_LEAD_MS), autoChargeDay };
  }
  return { kind: "charge", autoChargeDay };
}

export const formatRupees = (value: number) =>
  `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const formatDay = (date: Date | string | null) =>
  date
    ? new Date(date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })
    : "-";

export const formatShortDay = (date: Date | string) =>
  new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export const formatDayTime = (date: Date | string | null) =>
  date
    ? new Date(date).toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Kolkata",
      })
    : "-";

/* A yyyy-mm-dd IST calendar day, shown the same way as formatDay. */
export const formatIstDay = (day: string) => formatDay(istDayStart(day));

export const cycleUnit = (durationDays: number) =>
  durationDays >= 360 ? "year" : durationDays >= 85 ? "quarter" : "month";
