import React, { useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  BarChart3,
  BookOpen,
  Eye,
  FileText,
  Heart,
  IndianRupee,
  Layers,
  Package,
  Radio,
  RefreshCw,
  Receipt,
  ShoppingBag,
  Star,
  Ticket,
  TrendingUp,
  Undo2,
  Users,
  Wallet,
  CreditCard,
} from "lucide-react";
import { Button } from "./Button";
import { SegmentedControl } from "./SegmentedControl";
import { Skeleton } from "./Skeleton";
import { adminFormat } from "../helpers/adminFormat";
import { AnalyticsRange, AnalyticsRangeValues, AnalyticsBucket } from "../helpers/teacherAnalyticsTime";
import {
  ANALYTICS_KIND_PLURALS,
  ANALYTICS_RANGE_LABELS,
  bucketLabel,
  percent,
} from "../helpers/teacherAnalyticsLabels";
import { useAdminTeacherInsights, useRefreshAdminTeacherInsights } from "../helpers/useAdminTeacherInsights";
import type { TeacherAdminView } from "../endpoints/admin/teachers/list_GET.schema";
import type { OutputType as Insights } from "../endpoints/admin/teachers/insights_GET.schema";
import type { AnalyticsKpiPair } from "../endpoints/teacher/analytics/summary_GET.schema";
import type { AnalyticsSalesPoint } from "../endpoints/teacher/analytics/sales_GET.schema";
import styles from "./AdminTeacherInsights.module.css";

type Tone = "mint" | "peach" | "blue" | "butter" | "sage";
type ChartMetric = "earnings" | "orders";

const RANGE_OPTIONS = AnalyticsRangeValues.map((value) => ({
  value,
  label: ANALYTICS_RANGE_LABELS[value].replace(" days", "D").replace(" months", "M"),
  ariaLabel: `Last ${ANALYTICS_RANGE_LABELS[value]}`,
}));

const METRIC_OPTIONS = [
  { value: "earnings" as const, label: "Earnings" },
  { value: "orders" as const, label: "Orders" },
];

const TONE_CLASS: Record<Tone, string> = {
  mint: styles.toneMint,
  peach: styles.tonePeach,
  blue: styles.toneBlue,
  butter: styles.toneButter,
  sage: styles.toneSage,
};

type DeltaProps = { pair: AnalyticsKpiPair; invert?: boolean };

const DeltaChip = ({ pair, invert = false }: DeltaProps) => {
  const delta = adminFormat.delta(pair.current, pair.previous);
  let tone: string = styles.deltaFlat;
  if (delta.tone === "up") tone = invert ? styles.deltaBad : styles.deltaGood;
  if (delta.tone === "down") tone = invert ? styles.deltaGood : styles.deltaBad;
  if (delta.tone === "new") tone = styles.deltaNew;
  return <span className={`${styles.delta} ${tone}`}>{delta.text}</span>;
};

type KpiProps = {
  icon: React.ReactNode;
  tone: Tone;
  label: string;
  value: string;
  pair?: AnalyticsKpiPair;
  invert?: boolean;
  hint?: React.ReactNode;
};

const Kpi = ({ icon, tone, label, value, pair, invert, hint }: KpiProps) => (
  <div className={styles.kpi}>
    <div className={styles.kpiTop}>
      <span className={`${styles.kpiIcon} ${TONE_CLASS[tone]}`} aria-hidden="true">
        {icon}
      </span>
      {pair && <DeltaChip pair={pair} invert={invert} />}
    </div>
    <span className={styles.kpiLabel}>{label}</span>
    <span className={styles.kpiValue}>{value}</span>
    {hint && <span className={styles.kpiHint}>{hint}</span>}
  </div>
);

type ChartPoint = AnalyticsSalesPoint & { label: string; title: string };

type TipProps = { active?: boolean; payload?: Array<{ payload: ChartPoint }>; metric: ChartMetric };

const ChartTip = ({ active, payload, metric }: TipProps) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className={styles.tip}>
      <span className={styles.tipTitle}>{point.title}</span>
      {metric === "earnings" ? (
        <>
          <span className={styles.tipRow}>
            <span className={`${styles.swatch} ${styles.swatchNet}`} />
            Net {adminFormat.inr(point.net)}
          </span>
          <span className={styles.tipRow}>
            <span className={`${styles.swatch} ${styles.swatchFee}`} />
            Platform fee {adminFormat.inr(point.fee)}
          </span>
          <span className={styles.tipMeta}>
            Gross {adminFormat.inr(point.gross)} from {adminFormat.count(point.orders)}{" "}
            {point.orders === 1 ? "paid order" : "paid orders"}
          </span>
        </>
      ) : (
        <>
          <span className={styles.tipRow}>
            <span className={`${styles.swatch} ${styles.swatchOrders}`} />
            {adminFormat.count(point.orders)} {point.orders === 1 ? "paid order" : "paid orders"}
          </span>
          <span className={styles.tipMeta}>Gross {adminFormat.inr(point.gross)}</span>
        </>
      )}
    </div>
  );
};

const EarningsChart = ({ data, range }: { data: Insights; range: AnalyticsRange }) => {
  const [metric, setMetric] = useState<ChartMetric>("earnings");
  const bucket: AnalyticsBucket = data.bucket;
  const points: ChartPoint[] = data.series.map((point) => ({
    ...point,
    label: bucketLabel(point.bucket, bucket),
    title: bucketLabel(point.bucket, bucket, true),
  }));
  const hasActivity = points.some((point) => point.gross > 0 || point.orders > 0);
  const totals = points.reduce(
    (sum, point) => ({ net: sum.net + point.net, fee: sum.fee + point.fee, orders: sum.orders + point.orders }),
    { net: 0, fee: 0, orders: 0 }
  );
  const best = points.reduce<ChartPoint | null>(
    (top, point) => (point.net > (top?.net ?? 0) ? point : top),
    null
  );

  return (
    <section className={styles.card} aria-label="Earnings over time">
      <div className={styles.cardHead}>
        <div className={styles.cardTitleGroup}>
          <h3 className={styles.cardTitle}>Earnings trend</h3>
          <span className={styles.cardSubtitle}>
            by {bucket === "month" ? "month" : "day"}, last {ANALYTICS_RANGE_LABELS[range]}
          </span>
        </div>
        <SegmentedControl value={metric} onValueChange={setMetric} options={METRIC_OPTIONS} aria-label="Chart measure" />
      </div>

      {hasActivity && (
        <div className={styles.chartSummary}>
          <span>
            <strong className={styles.summaryValue}>{adminFormat.inr(totals.net)}</strong> net to the teacher
          </span>
          <span>
            <strong className={styles.summaryValue}>{adminFormat.inr(totals.fee)}</strong> platform fee
          </span>
          {best && best.net > 0 && (
            <span>
              Best {bucket === "month" ? "month" : "day"}{" "}
              <strong className={styles.summaryValue}>{best.title}</strong> at {adminFormat.inr(best.net)}
            </span>
          )}
        </div>
      )}

      {!hasActivity ? (
        <div className={styles.empty}>
          <span className={styles.emptyIcon} aria-hidden="true">
            <BarChart3 size={20} />
          </span>
          <p className={styles.emptyTitle}>No sales in the last {ANALYTICS_RANGE_LABELS[range]}</p>
          <p className={styles.emptyText}>Pick a longer period above to look further back.</p>
        </div>
      ) : (
        <>
          <div className={styles.chart}>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={points} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="22%">
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  interval={points.length <= 12 ? 0 : "preserveStartEnd"}
                  minTickGap={8}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                />
                <YAxis
                  tickFormatter={metric === "earnings" ? adminFormat.inrCompact : adminFormat.count}
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  width={52}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                />
                <Tooltip cursor={{ fill: "var(--muted)" }} content={<ChartTip metric={metric} />} />
                {metric === "earnings" ? (
                  [
                    <Bar key="net" dataKey="net" stackId="money" fill="var(--fc-mint-edge)" maxBarSize={36} />,
                    <Bar
                      key="fee"
                      dataKey="fee"
                      stackId="money"
                      fill="var(--fc-peach-line)"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={36}
                    />,
                  ]
                ) : (
                  <Bar dataKey="orders" fill="var(--fc-blue-edge)" radius={[4, 4, 0, 0]} maxBarSize={36} />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className={styles.legend}>
            {metric === "earnings" ? (
              <>
                <span className={styles.legendItem}>
                  <span className={`${styles.swatch} ${styles.swatchNet}`} />
                  Net to teacher
                </span>
                <span className={styles.legendItem}>
                  <span className={`${styles.swatch} ${styles.swatchFee}`} />
                  Platform fee
                </span>
                <span className={styles.legendNote}>Bar height is gross after discounts</span>
              </>
            ) : (
              <span className={styles.legendItem}>
                <span className={`${styles.swatch} ${styles.swatchOrders}`} />
                Paid orders ({adminFormat.count(totals.orders)} in total)
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
};

const SalesMix = ({ data }: { data: Insights }) => {
  const rows = data.byKind
    .filter((row) => row.paidUnits + row.freeUnits > 0)
    .sort((a, b) => b.gross - a.gross || b.paidUnits + b.freeUnits - (a.paidUnits + a.freeUnits));
  const totalGross = rows.reduce((sum, row) => sum + row.gross, 0);
  const anyUnits = rows.length > 0;

  return (
    <section className={styles.card} aria-label="Sales by product type">
      <div className={styles.cardHead}>
        <h3 className={styles.cardTitle}>Sales by product type</h3>
      </div>
      {!anyUnits ? (
        <p className={styles.mutedNote}>Nothing sold or claimed in this period.</p>
      ) : (
        <ul className={styles.mixList}>
          {rows.map((row) => {
            const share = adminFormat.share(row.gross, totalGross);
            return (
              <li key={row.kind} className={styles.mixRow}>
                <div className={styles.mixLine}>
                  <span className={styles.mixName}>{ANALYTICS_KIND_PLURALS[row.kind]}</span>
                  <span className={styles.mixAmount}>{adminFormat.inr(row.gross)}</span>
                </div>
                <div className={styles.mixTrack} aria-hidden="true">
                  <span className={styles.mixFill} style={{ width: `${share}%` }} />
                </div>
                <span className={styles.mixMeta}>
                  {adminFormat.count(row.paidUnits)} paid, {adminFormat.count(row.freeUnits)} free
                  {totalGross > 0 && <> - {percent(share)} of gross</>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {data.coupons.redemptions > 0 && (
        <div className={styles.coupons}>
          <span className={styles.couponHead}>
            <Ticket size={14} aria-hidden="true" />
            {adminFormat.count(data.coupons.redemptions)} coupon{" "}
            {data.coupons.redemptions === 1 ? "order" : "orders"}, {adminFormat.inr(data.coupons.discount)} off
          </span>
          <div className={styles.codeList}>
            {data.coupons.topCodes.map((code) => (
              <span key={code.code} className={styles.code}>
                {code.code}
                <span className={styles.codeCount}>{adminFormat.count(code.redemptions)}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

const WalletCard = ({ data }: { data: Insights }) => {
  const { wallet } = data;
  const deductions = wallet.totalSponsored + wallet.totalPrizeDeductions + wallet.totalSubscriptionWalletPayments;
  const rows: Array<{ label: string; value: number; sign?: "+" | "-" }> = [
    { label: `Lifetime earnings (${adminFormat.count(wallet.lifetimeSales)} sales)`, value: wallet.totalEarned },
    { label: "Creator bonuses", value: wallet.totalCampaignBonuses, sign: "+" },
    { label: `Withdrawn (${adminFormat.count(wallet.withdrawalCount)})`, value: wallet.totalWithdrawn, sign: "-" },
    { label: "Pending withdrawals", value: wallet.totalPendingWithdrawals, sign: "-" },
    { label: "Sponsorships, prizes and plans", value: deductions, sign: "-" },
  ];

  return (
    <section className={styles.card} aria-label="Wallet">
      <div className={styles.cardHead}>
        <h3 className={styles.cardTitle}>Wallet</h3>
        <span className={styles.cardSubtitle}>all time</span>
      </div>
      <div className={styles.balance}>
        <span className={`${styles.kpiIcon} ${styles.toneMint}`} aria-hidden="true">
          <Wallet size={18} />
        </span>
        <div className={styles.balanceText}>
          <span className={styles.balanceLabel}>Available balance</span>
          <span className={styles.balanceValue}>{adminFormat.inr(wallet.availableBalance)}</span>
        </div>
      </div>
      <dl className={styles.ledger}>
        {rows.map((row) => (
          <div key={row.label} className={styles.ledgerRow}>
            <dt>{row.label}</dt>
            <dd>
              {row.sign && row.value > 0 ? `${row.sign} ` : ""}
              {adminFormat.inr(row.value)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

const CatalogueCard = ({ data, teacher }: { data: Insights; teacher: TeacherAdminView }) => {
  const items = [
    { icon: <Users size={16} />, label: "Students", value: data.audience.students },
    { icon: <Heart size={16} />, label: "Followers", value: data.audience.followers },
    { icon: <FileText size={16} />, label: "Test series", value: teacher.testsCount },
    { icon: <BookOpen size={16} />, label: "Courses", value: teacher.coursesCount },
    { icon: <Radio size={16} />, label: "Live tests", value: teacher.liveTestsCount },
    { icon: <Package size={16} />, label: "Study notes", value: teacher.productsCount },
    { icon: <Layers size={16} />, label: "Bundles", value: teacher.bundlesCount },
  ];
  return (
    <section className={styles.card} aria-label="Audience and catalogue">
      <div className={styles.cardHead}>
        <h3 className={styles.cardTitle}>Audience and catalogue</h3>
        <span className={styles.cardSubtitle}>live items, all time</span>
      </div>
      <div className={styles.statGrid}>
        {items.map((item) => (
          <div key={item.label} className={styles.stat}>
            <span className={styles.statIcon} aria-hidden="true">
              {item.icon}
            </span>
            <span className={styles.statValue}>{adminFormat.count(item.value)}</span>
            <span className={styles.statLabel}>{item.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
};

const LoadingState = () => (
  <div className={styles.loading} aria-busy="true">
    <div className={styles.kpiGrid}>
      {Array.from({ length: 8 }).map((_, index) => (
        <Skeleton key={index} className={styles.kpiSkeleton} />
      ))}
    </div>
    <Skeleton className={styles.chartSkeleton} />
  </div>
);

export const AdminTeacherInsights = ({ teacher }: { teacher: TeacherAdminView }) => {
  const [range, setRange] = useState<AnalyticsRange>("30d");
  const { data, isPending, isFetching, isError, error } = useAdminTeacherInsights(teacher.id, range);
  const refresh = useRefreshAdminTeacherInsights();
  const shownRange = data?.range ?? range;
  const vs = `vs previous ${ANALYTICS_RANGE_LABELS[shownRange]}`;

  return (
    <div className={styles.root}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarText}>
          <h3 className={styles.toolbarTitle}>Performance</h3>
          <span className={styles.toolbarHint}>Changes are {vs}. Same figures the teacher sees in Analytics.</span>
        </div>
        <div className={styles.toolbarControls}>
          <SegmentedControl value={range} onValueChange={setRange} options={RANGE_OPTIONS} aria-label="Period" />
          <Button
            variant="outline"
            size="icon-lg"
            onClick={() => refresh(teacher.id)}
            disabled={isFetching}
            aria-label="Refresh insights"
          >
            <RefreshCw size={16} className={isFetching ? styles.spin : undefined} />
          </Button>
        </div>
      </div>

      {isError && (
        <p className={styles.error} role="alert">
          Insights could not be loaded. {error instanceof Error ? error.message : "Try again in a moment."}
        </p>
      )}

      {isPending && !data ? (
        <LoadingState />
      ) : data ? (
        <div className={styles.content} aria-busy={isFetching}>
          <div className={styles.kpiGrid}>
            <Kpi
              icon={<IndianRupee size={18} />}
              tone="mint"
              label="Net earnings"
              value={adminFormat.inr(data.kpis.net.current)}
              pair={data.kpis.net}
              hint="after platform fee"
            />
            <Kpi
              icon={<TrendingUp size={18} />}
              tone="peach"
              label="Gross sales"
              value={adminFormat.inr(data.kpis.gross.current)}
              pair={data.kpis.gross}
              hint={`${adminFormat.inr(data.kpis.gross.current - data.kpis.net.current)} platform fee`}
            />
            <Kpi
              icon={<ShoppingBag size={18} />}
              tone="blue"
              label="Paid orders"
              value={adminFormat.count(data.kpis.orders.current)}
              pair={data.kpis.orders}
              hint={`${adminFormat.count(data.kpis.freeOrders.current)} free claims`}
            />
            <Kpi
              icon={<Receipt size={18} />}
              tone="butter"
              label="Avg order value"
              value={adminFormat.inr(data.kpis.averageOrderValue.current)}
              pair={data.kpis.averageOrderValue}
              hint="gross per paid order"
            />
            <Kpi
              icon={<Eye size={18} />}
              tone="sage"
              label="Visitors"
              value={adminFormat.count(data.kpis.visitors.current)}
              pair={data.kpis.visitors}
              hint={`${adminFormat.count(data.kpis.views.current)} page views`}
            />
            <Kpi
              icon={<CreditCard size={18} />}
              tone="blue"
              label="Checkout success"
              value={
                data.kpis.paymentAttempts.current === 0
                  ? "-"
                  : percent((data.kpis.paymentsPaid.current / data.kpis.paymentAttempts.current) * 100)
              }
              hint={`${adminFormat.count(data.kpis.paymentsPaid.current)} of ${adminFormat.count(
                data.kpis.paymentAttempts.current
              )} payments went through`}
            />
            <Kpi
              icon={<Star size={18} />}
              tone="butter"
              label="Avg rating"
              value={data.kpis.reviews.current === 0 ? "-" : `${data.kpis.averageRating.current.toFixed(1)} / 5`}
              hint={`${adminFormat.count(data.kpis.reviews.current)} new ${
                data.kpis.reviews.current === 1 ? "review" : "reviews"
              }`}
            />
            <Kpi
              icon={<Undo2 size={18} />}
              tone="peach"
              label="Refunds"
              value={adminFormat.count(data.kpis.refunds.current)}
              pair={data.kpis.refunds}
              invert
              hint={`${percent(data.kpis.refundRate.current)} refund rate`}
            />
          </div>

          <EarningsChart data={data} range={shownRange} />

          <div className={styles.split}>
            <SalesMix data={data} />
            <WalletCard data={data} />
          </div>

          <CatalogueCard data={data} teacher={teacher} />
        </div>
      ) : null}
    </div>
  );
};
