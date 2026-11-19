import React, { useEffect, useState } from "react";
import { BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Skeleton } from "./Skeleton";
import { SegmentedControl } from "./SegmentedControl";
import type { TrendBucket } from "../endpoints/admin/dashboard/trends_GET.schema";
import { useAdminDashboardTrends } from "../helpers/useAdminDashboardTrends";
import { adminFormat } from "../helpers/adminFormat";
import styles from "./AdminTrendChart.module.css";

type Grain = "monthly" | "weekly" | "daily";
type Metric = "revenue" | "signups";

const GRAIN_KEY = "admin_trend_grain";
const METRIC_KEY = "admin_trend_metric";

const GRAIN_OPTIONS = [
  { value: "monthly" as const, label: "Months" },
  { value: "weekly" as const, label: "Weeks" },
  { value: "daily" as const, label: "Days" },
];
const METRIC_OPTIONS = [
  { value: "revenue" as const, label: "Revenue" },
  { value: "signups" as const, label: "Users" },
];

const TITLES: Record<Metric, string> = {
  revenue: "Revenue",
  signups: "New users",
};

const UNITS: Record<Grain, string> = { monthly: "month", weekly: "week", daily: "day" };
const SUBTITLES: Record<Grain, string> = {
  monthly: "by month, last 12 months",
  weekly: "by week, last 12 weeks",
  daily: "by day, last 30 days",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const parts = (start: string) => {
  const [y, m, d] = start.split("-").map(Number);
  return { y, m: m - 1, d };
};

const shortLabel = (start: string, grain: Grain, index: number) => {
  const { y, m, d } = parts(start);
  if (grain !== "monthly") return `${d} ${MONTHS[m]}`;
  return index === 0 || m === 0 ? `${MONTHS[m]} '${String(y).slice(2)}` : MONTHS[m];
};

const longLabel = (start: string, grain: Grain) => {
  const { y, m, d } = parts(start);
  if (grain === "monthly") return `${MONTHS_LONG[m]} ${y}`;
  if (grain === "daily") return `${d} ${MONTHS_LONG[m]} ${y}`;
  const end = new Date(Date.UTC(y, m, d + 6));
  return `Week of ${d} ${MONTHS[m]} - ${end.getUTCDate()} ${MONTHS[end.getUTCMonth()]}`;
};

const valueOf = (bucket: TrendBucket, metric: Metric) =>
  metric === "revenue" ? bucket.revenue : bucket.students + bucket.teachers;

const plural = (n: number, one: string, many: string) => `${adminFormat.count(n)} ${n === 1 ? one : many}`;

/** Recharts passes a Cell's radius to the bar shape, but Cell types it as an SVG number attribute. */
const ROUNDED_TOP = [4, 4, 0, 0] as unknown as number;

const readStored = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  try {
    const stored = window.localStorage.getItem(key);
    if (stored && (allowed as readonly string[]).includes(stored)) return stored as T;
  } catch {
    // Storage unavailable: fall back to the default.
  }
  return fallback;
};

const store = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Preference simply resets next visit.
  }
};

type Point = TrendBucket & { label: string; title: string; value: number; previous: number | null; current: boolean };

type TipProps = { active?: boolean; payload?: Array<{ payload: Point }>; metric: Metric; grain: Grain };

const ChartTip = ({ active, payload, metric, grain }: TipProps) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  const delta = point.previous ? adminFormat.delta(point.value, point.previous) : null;
  return (
    <div className={styles.tip}>
      <span className={styles.tipTitle}>
        {point.title}
        {point.current && <span className={styles.tipNote}> (so far)</span>}
      </span>
      {metric === "signups" ? (
        <>
          <span className={styles.tipValue}>{plural(point.value, "sign-up", "sign-ups")}</span>
          <span className={styles.tipRow}>
            <span className={`${styles.swatch} ${styles.swatchStudents}`} />
            {plural(point.students, "student", "students")}
          </span>
          <span className={styles.tipRow}>
            <span className={`${styles.swatch} ${styles.swatchTeachers}`} />
            {plural(point.teachers, "teacher", "teachers")}
          </span>
        </>
      ) : (
        <>
          <span className={styles.tipValue}>{adminFormat.inr(point.revenue)}</span>
          <span className={styles.tipMeta}>{plural(point.orders, "order", "orders")}</span>
        </>
      )}
      {delta && (
        <span className={`${styles.tipDelta} ${styles[delta.tone]}`}>
          {delta.text} vs previous {UNITS[grain]}
        </span>
      )}
    </div>
  );
};

type Props = { enabled: boolean; className?: string };

/**
 * Monthly, weekly or daily bars for revenue, or for new students and teachers stacked in two colours.
 * The last bar is the current period.
 */
export const AdminTrendChart = ({ enabled, className }: Props) => {
  const [grain, setGrain] = useState<Grain>("monthly");
  const [metric, setMetric] = useState<Metric>("revenue");

  useEffect(() => {
    setGrain(readStored(GRAIN_KEY, ["monthly", "weekly", "daily"] as const, "monthly"));
    const storedMetric = readStored(METRIC_KEY, ["revenue", "students", "signups"] as const, "revenue");
    setMetric(storedMetric === "students" ? "signups" : storedMetric);
  }, []);

  const { data, isPending, isError, error } = useAdminDashboardTrends(grain, enabled);
  const buckets = data?.period === grain ? data.buckets : (data?.buckets ?? []);
  const chartGrain: Grain = data?.period ?? grain;

  const points: Point[] = buckets.map((bucket, index) => {
    const before = index > 0 ? buckets[index - 1] : null;
    return {
      ...bucket,
      label: shortLabel(bucket.start, chartGrain, index),
      title: longLabel(bucket.start, chartGrain),
      value: valueOf(bucket, metric),
      previous: before ? valueOf(before, metric) : null,
      current: index === buckets.length - 1,
    };
  });

  const changeGrain = (value: Grain) => {
    setGrain(value);
    store(GRAIN_KEY, value);
  };
  const changeMetric = (value: Metric) => {
    setMetric(value);
    store(METRIC_KEY, value);
  };

  const unit = UNITS[chartGrain];
  const subtitle = SUBTITLES[chartGrain];
  const latest = points[points.length - 1];
  const before = points.length > 1 ? points[points.length - 2] : null;
  const thisPeriod = chartGrain === "daily" ? "today" : `this ${unit}`;
  const lastPeriod = chartGrain === "daily" ? "yesterday" : `last ${unit}`;

  return (
    <section className={`${styles.card} ${className ?? ""}`.trim()} aria-label={`${TITLES[metric]} ${subtitle}`}>
      <div className={styles.head}>
        <div className={styles.titleGroup}>
          <h2 className={styles.title}>{TITLES[metric]}</h2>
          <span className={styles.subtitle}>{subtitle}</span>
        </div>
        <div className={styles.controls}>
          <SegmentedControl value={metric} onValueChange={changeMetric} options={METRIC_OPTIONS} aria-label="Measure" />
          <SegmentedControl value={grain} onValueChange={changeGrain} options={GRAIN_OPTIONS} aria-label="Group by" />
        </div>
      </div>

      {latest && metric === "signups" && (
        <p className={styles.summary}>
          <span className={styles.summaryValue}>{adminFormat.count(latest.students)}</span>{" "}
          {latest.students === 1 ? "student" : "students"} and{" "}
          <span className={styles.summaryValue}>{adminFormat.count(latest.teachers)}</span>{" "}
          {latest.teachers === 1 ? "teacher" : "teachers"} {thisPeriod} so far
          {before && (
            <>
              , against {adminFormat.count(before.students)} and {adminFormat.count(before.teachers)} {lastPeriod}
            </>
          )}
        </p>
      )}

      {latest && metric === "revenue" && (
        <p className={styles.summary}>
          <span className={styles.summaryValue}>{adminFormat.inr(latest.value)}</span> {thisPeriod} so far
          {latest.previous !== null && (
            <>
              , against {adminFormat.inr(latest.previous)} {lastPeriod}
            </>
          )}
        </p>
      )}

      {isError ? (
        <p className={styles.error} role="alert">
          The chart could not be loaded. {error instanceof Error ? error.message : ""}
        </p>
      ) : isPending && points.length === 0 ? (
        <Skeleton className={styles.skeleton} />
      ) : (
        <div className={styles.chart}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart
              data={points}
              margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
              barCategoryGap={chartGrain === "daily" ? "18%" : "24%"}
            >
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
                minTickGap={6}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              />
              <YAxis
                tickFormatter={metric === "revenue" ? adminFormat.inrCompact : adminFormat.count}
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                width={52}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              />
              <Tooltip cursor={{ fill: "var(--muted)" }} content={<ChartTip metric={metric} grain={chartGrain} />} />
              {metric === "signups" ? (
                [
                  <Bar key="students" dataKey="students" stackId="signups" fill="var(--chart-color-1)" maxBarSize={44}>
                    {points.map((point) => (
                      <Cell key={point.start} radius={point.teachers > 0 ? 0 : ROUNDED_TOP} />
                    ))}
                  </Bar>,
                  <Bar
                    key="teachers"
                    dataKey="teachers"
                    stackId="signups"
                    fill="var(--chart-color-5)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={44}
                  />,
                ]
              ) : (
                <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={44}>
                  {points.map((point) => (
                    <Cell key={point.start} fill={point.current ? "var(--chart-color-2)" : "var(--chart-color-1)"} />
                  ))}
                </Bar>
              )}
            </BarChart>
          </ResponsiveContainer>
          {metric === "signups" ? (
            <div className={styles.legend}>
              <span className={styles.legendItem}>
                <span className={`${styles.swatch} ${styles.swatchStudents}`} />
                Students
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.swatch} ${styles.swatchTeachers}`} />
                Teachers
              </span>
              <span className={styles.legendNote}>Last bar is {thisPeriod} so far</span>
            </div>
          ) : (
            <div className={styles.legend}>
              <span className={styles.legendItem}>
                <span className={styles.swatch} />
                {chartGrain === "daily" ? "Full days" : `Full ${unit}s`}
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.swatch} ${styles.swatchCurrent}`} />
                {chartGrain === "daily" ? "Today so far" : `This ${unit} so far`}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
};