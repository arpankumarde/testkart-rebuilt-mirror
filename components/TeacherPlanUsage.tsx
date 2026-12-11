import React from "react";
import { useSubscriptionUsageQuery } from "../helpers/useTeacherSubscription";
import { PUBLISH_KINDS, PUBLISH_KIND_NOUNS } from "../helpers/planLimits";
import { Skeleton } from "./Skeleton";
import styles from "./TeacherPlanUsage.module.css";

type Meter = { label: string; used: number; limit: number | null; hint?: string };

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function MeterRow({ label, used, limit, hint, custom }: Meter & { custom: boolean }) {
  const unlimited = limit === null;
  const blocked = limit === 0;
  const full = !unlimited && !blocked && used >= limit;
  const pct = unlimited || blocked ? 0 : Math.min(100, Math.round((used / limit) * 100));
  const offText = custom ? "Off for your account" : "Not on this plan";
  return (
    <li className={styles.row}>
      <div className={styles.rowHead}>
        <span className={styles.label}>{label}</span>
        <span className={`${styles.count} ${full ? styles.countFull : ""}`}>
          {blocked
            ? used > 0
              ? `${used.toLocaleString("en-IN")} in use - ${offText.toLowerCase()}`
              : offText
            : unlimited
              ? `${used.toLocaleString("en-IN")} used - Unlimited`
              : `${used.toLocaleString("en-IN")} of ${limit.toLocaleString("en-IN")} - ${Math.max(0, limit - used).toLocaleString("en-IN")} left`}
        </span>
      </div>
      {!unlimited && !blocked && (
        <div
          className={styles.track}
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={Math.min(used, limit)}
        >
          <div className={`${styles.fill} ${full ? styles.fillFull : ""}`} style={{ width: `${pct}%` }} />
        </div>
      )}
      {full && <span className={styles.fullNote}>Limit reached{hint ? `. ${hint}` : ""}</span>}
    </li>
  );
}

/** What the teacher's plan allows next to what the account uses now. */
export const TeacherPlanUsage: React.FC<{ onViewPlans?: () => void }> = ({ onViewPlans }) => {
  const query = useSubscriptionUsageQuery();

  if (query.isPending) {
    return (
      <section className={styles.card} aria-hidden>
        <Skeleton style={{ height: "1.25rem", width: "10rem" }} />
        <Skeleton style={{ height: "6rem", width: "100%" }} />
      </section>
    );
  }
  if (!query.data) return null;

  const { planBaseName, limits, usage, customLimits } = query.data;
  const publishMeters: Meter[] = PUBLISH_KINDS.map((kind) => ({
    label: `Published ${PUBLISH_KIND_NOUNS[kind].many}`,
    used: usage.published[kind],
    limit: limits.publish[kind],
    hint: customLimits || planBaseName === "Business"
      ? "Live items stay live; unpublish one to publish more"
      : "Live items stay live; unpublish one or upgrade to publish more",
  }));
  const otherMeters: Meter[] = [
    { label: "Active promo codes", used: usage.activePromoCodes, limit: limits.activePromoCodes },
    { label: "Sponsored students this month", used: usage.sponsorshipsThisMonth, limit: limits.sponsorshipsPerMonth, hint: "Platform fee applies; count resets on the 1st" },
    { label: "AI questions today", used: usage.aiQuestionsToday, limit: limits.aiQuestionsPerDay, hint: "Resets at midnight UTC" },
  ];
  const anyFull = [...publishMeters, ...otherMeters].some((m) => m.limit !== null && m.limit > 0 && m.used >= m.limit);

  return (
    <section className={styles.card} aria-labelledby="plan-usage-title">
      <div className={styles.head}>
        <div>
          <h2 id="plan-usage-title" className={styles.title}>
            {customLimits ? "Your account limits" : `Your ${planBaseName} plan limits`}
          </h2>
          <p className={styles.lede}>
            {customLimits ? "Some of these limits were set for your account by Testkart. " : ""}
            Live tests count as test series and live courses as courses. Items waiting for review count too.
          </p>
        </div>
        {anyFull && onViewPlans && planBaseName !== "Business" && (
          <button type="button" className={styles.upgrade} onClick={onViewPlans}>
            See higher limits
          </button>
        )}
      </div>
      <div className={styles.columns}>
        <ul className={styles.list}>
          {publishMeters.map((m) => (
            <MeterRow key={m.label} {...m} label={capitalize(m.label)} custom={!!customLimits} />
          ))}
        </ul>
        <ul className={styles.list}>
          {otherMeters.map((m) => (
            <MeterRow key={m.label} {...m} custom={!!customLimits} />
          ))}
        </ul>
      </div>
    </section>
  );
};
