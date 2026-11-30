import React, { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Switch } from "./Switch";
import { Skeleton } from "./Skeleton";
import { SegmentedControl } from "./SegmentedControl";
import { useAutopilotChannelStats, useAutopilotSettingsMutation } from "../helpers/useAdminAutopilot";
import type { AutopilotChannel, ChannelBucket, ChannelTotals } from "../helpers/autopilotChannelStats";
import styles from "./AutopilotChannels.module.css";

type Switches = Record<AutopilotChannel, boolean>;
type Period = "7" | "30" | "90" | "custom";
type Filter = "all" | AutopilotChannel;
type Metric = "spend" | "paidOrders" | "sales";

const CHANNELS: { key: AutopilotChannel; label: string; color: string; off: string }[] = [
  {
    key: "whatsapp",
    label: "WhatsApp",
    color: "var(--success)",
    off: "First messages and Tcoin offers go by email instead. People with no usable email get nothing.",
  },
  {
    key: "email",
    label: "Email",
    color: "var(--info)",
    off: "No autopilot emails, and a WhatsApp message that fails is not sent again by email. People with no WhatsApp get nothing.",
  },
  {
    key: "push",
    label: "App push",
    color: "var(--chart-color-5)",
    off: "No app notifications. The app does not register for notifications yet, so nothing goes out here today.",
  },
];
const LABEL: Record<AutopilotChannel, string> = { whatsapp: "WhatsApp", email: "Email", push: "App push" };

const PERIODS = [
  { value: "7" as const, label: "7 days" },
  { value: "30" as const, label: "30 days" },
  { value: "90" as const, label: "90 days" },
  { value: "custom" as const, label: "Custom" },
];
const FILTERS = [
  { value: "all" as const, label: "All channels" },
  { value: "whatsapp" as const, label: "WhatsApp" },
  { value: "email" as const, label: "Email" },
  { value: "push" as const, label: "App push" },
];
const METRICS = [
  { value: "spend" as const, label: "Spend" },
  { value: "paidOrders" as const, label: "Paid orders" },
  { value: "sales" as const, label: "Sales" },
];

const IST_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const istDay = (offsetDays = 0) => new Date(Date.now() + IST_MS - offsetDays * DAY_MS).toISOString().slice(0, 10);
const ddmmyyyy = (isoDay: string) => isoDay.split("-").reverse().join("-");
const ddmm = (isoDay: string) => isoDay.split("-").slice(1).reverse().join("-");

const inr = (value: number) => `Rs ${Math.round(value).toLocaleString("en-IN")}`;
const count = (value: number) => Math.round(value).toLocaleString("en-IN");
const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(part / whole < 0.1 ? 1 : 0)}%` : "-");
const spendOf = (t: ChannelTotals) => t.messageSpend + t.offerSpend;
const perOrder = (t: ChannelTotals) => (t.paidOrders > 0 ? inr(spendOf(t) / t.paidOrders) : "-");
const takePerRupee = (t: ChannelTotals) => (spendOf(t) > 0 ? `Rs ${(t.take / spendOf(t)).toFixed(2)}` : "-");

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className={styles.tile}>
      <div className={styles.tileLabel}>{label}</div>
      <div className={styles.tileValue}>{value}</div>
      {note ? <div className={styles.tileNote}>{note}</div> : null}
    </div>
  );
}

function ChannelSwitches({ switches }: { switches: Switches | undefined }) {
  const mutation = useAutopilotSettingsMutation();
  const allOff = switches ? !switches.email && !switches.whatsapp && !switches.push : false;
  const toggle = (channel: AutopilotChannel, on: boolean) =>
    mutation.mutate(
      { channels: { [channel]: on } },
      {
        onSuccess: () => toast(`${LABEL[channel]} ${on ? "switched on" : "switched off"} for the autopilot`),
        onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save"),
      }
    );
  return (
    <section className={styles.card}>
      <h2 className={styles.cardTitle}>Channels the autopilot can use</h2>
      <p className={styles.cardSub}>
        Switch a channel off to stop autopilot messages on it; the next channel the student can get is used instead. A
        step due while its channel is off is not sent later on it. Replies to WhatsApp buttons and live class notices are
        not affected.
      </p>
      {!switches ? (
        <Skeleton className={styles.switchSkeleton} />
      ) : (
        <div className={styles.switchRows}>
          {CHANNELS.map((channel) => (
            <div key={channel.key} className={styles.switchRow}>
              <div>
                <div className={styles.switchName}>
                  <span className={styles.swatch} style={{ background: channel.color }} />
                  {channel.label}
                </div>
                <div className={styles.switchHint}>Off: {channel.off}</div>
              </div>
              <label className={styles.switchLabel}>
                <Switch
                  checked={switches[channel.key]}
                  disabled={mutation.isPending}
                  onCheckedChange={(on) => toggle(channel.key, on)}
                  aria-label={`${channel.label} for the autopilot`}
                />
                {switches[channel.key] ? "On" : "Off"}
              </label>
            </div>
          ))}
        </div>
      )}
      {allOff ? (
        <div className={styles.warning}>
          Every channel is off, so each due step is skipped. To pause the autopilot without losing steps, switch the
          autopilot itself off instead.
        </div>
      ) : null}
    </section>
  );
}

type Point = { start: string; label: string } & Record<AutopilotChannel, number> & { bucket: ChannelBucket };

function ChartTip({
  active,
  payload,
  metric,
  shown,
  grain,
}: {
  active?: boolean;
  payload?: { payload: Point }[];
  metric: Metric;
  shown: typeof CHANNELS;
  grain: "day" | "week";
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  const format = metric === "paidOrders" ? count : inr;
  const total = shown.reduce((sum, c) => sum + point[c.key], 0);
  return (
    <div className={styles.tip}>
      <div className={styles.tipHead}>
        {grain === "week" ? `Week of ${ddmmyyyy(point.start)}` : ddmmyyyy(point.start)}
      </div>
      {shown.map((c) => (
        <div key={c.key} className={styles.tipRow}>
          <span className={styles.swatch} style={{ background: c.color }} />
          <span>{c.label}</span>
          <strong>{format(point[c.key])}</strong>
        </div>
      ))}
      {shown.length > 1 ? (
        <div className={styles.tipRow}>
          <span>Total</span>
          <strong>{format(total)}</strong>
        </div>
      ) : null}
    </div>
  );
}

export function AutopilotChannels({ switches, active }: { switches: Switches | undefined; active: boolean }) {
  const [period, setPeriod] = useState<Period>("30");
  const [customFrom, setCustomFrom] = useState(() => istDay(29));
  const [customTo, setCustomTo] = useState(() => istDay(0));
  const [filter, setFilter] = useState<Filter>("all");
  const [metric, setMetric] = useState<Metric>("spend");

  const range =
    period === "custom" ? { from: customFrom, to: customTo } : { from: istDay(Number(period) - 1), to: istDay(0) };
  const rangeValid = Boolean(range.from && range.to && range.from <= range.to);
  const stats = useAutopilotChannelStats(range, active && rangeValid);
  const data = stats.data;

  const shown = filter === "all" ? CHANNELS : CHANNELS.filter((c) => c.key === filter);
  const totals: ChannelTotals | null = data ? (filter === "all" ? data.all : data.channels[filter]) : null;

  const points: Point[] = useMemo(
    () =>
      (data?.series ?? []).map((bucket) => {
        const value = (c: AutopilotChannel) => {
          const v = bucket.channels[c];
          return metric === "spend" ? v.spend : metric === "paidOrders" ? v.paidOrders : v.sales;
        };
        return {
          start: bucket.start,
          label: ddmm(bucket.start),
          whatsapp: value("whatsapp"),
          email: value("email"),
          push: value("push"),
          bucket,
        };
      }),
    [data, metric]
  );

  const tableRows = data
    ? CHANNELS.filter((c) => c.key !== "push" || data.channels.push.sent > 0 || switches?.push === false).map((c) => ({
        key: c.key,
        label: c.label,
        color: c.color,
        t: data.channels[c.key],
      }))
    : [];

  return (
    <div className={styles.wrap}>
      <ChannelSwitches switches={switches} />

      <section className={styles.card}>
        <div className={styles.cardHead}>
          <div>
            <h2 className={styles.cardTitle}>Spend and conversions</h2>
            <p className={styles.cardSub}>
              {data ? `${ddmmyyyy(data.from)} to ${ddmmyyyy(data.to)}, IST. ` : ""}
              Spend is what the messages cost plus the Tcoin offers they carried. A conversion is an order from a student who
              clicked a message on that channel in the 72 hours before buying, so it is an upper bound, not the lift.
            </p>
          </div>
          <div className={styles.controls}>
            <SegmentedControl value={period} onValueChange={setPeriod} options={PERIODS} aria-label="Period" />
            {period === "custom" ? (
              <div className={styles.dates}>
                <label className={styles.dateLabel}>
                  From
                  <input
                    type="date"
                    className={styles.date}
                    value={customFrom}
                    max={customTo || undefined}
                    onChange={(event) => setCustomFrom(event.target.value)}
                  />
                </label>
                <label className={styles.dateLabel}>
                  To
                  <input
                    type="date"
                    className={styles.date}
                    value={customTo}
                    min={customFrom || undefined}
                    max={istDay(0)}
                    onChange={(event) => setCustomTo(event.target.value)}
                  />
                </label>
              </div>
            ) : null}
          </div>
        </div>

        <SegmentedControl value={filter} onValueChange={setFilter} options={FILTERS} aria-label="Channel" className={styles.filter} />

        {!rangeValid ? <div className={styles.errorBox}>Pick a start date on or before the end date.</div> : null}
        {stats.error ? (
          <div className={styles.errorBox}>{stats.error instanceof Error ? stats.error.message : "Could not load"}</div>
        ) : null}

        {!totals ? (
          <Skeleton className={styles.tilesSkeleton} />
        ) : (
          <div className={styles.tiles}>
            <Tile
              label="Spend"
              value={inr(spendOf(totals))}
              note={`${inr(totals.messageSpend)} messages, ${inr(totals.offerSpend)} Tcoin offers`}
            />
            <Tile label="Messages sent" value={count(totals.sent)} note={`${pct(totals.clicked, totals.sent)} clicked`} />
            <Tile
              label="Paid orders"
              value={count(totals.paidOrders)}
              note={`${pct(totals.paidOrders, totals.sent)} of messages sent, plus ${count(totals.freeOrders)} free ${totals.freeOrders === 1 ? "order" : "orders"}`}
            />
            <Tile label="Sales" value={inr(totals.sales)} note={`${count(totals.buyers)} paying students`} />
            <Tile label="Testkart take" value={inr(totals.take)} note={`${takePerRupee(totals)} for every Rs 1 spent`} />
            <Tile label="Cost per paid order" value={perOrder(totals)} />
          </div>
        )}
      </section>

      <section className={styles.card}>
        <div className={styles.cardHead}>
          <div>
            <h2 className={styles.cardTitle}>Over time</h2>
            <p className={styles.cardSub}>
              {data?.grain === "week" ? "By week, starting Monday." : "By day."} Orders count on the day they were paid; spend
              on the day the message was made.
            </p>
          </div>
          <SegmentedControl value={metric} onValueChange={setMetric} options={METRICS} aria-label="Measure" />
        </div>
        <div className={styles.legend}>
          {shown.map((c) => (
            <span key={c.key} className={styles.legendItem}>
              <span className={styles.swatch} style={{ background: c.color }} />
              {c.label}
            </span>
          ))}
        </div>
        {!data ? (
          <Skeleton className={styles.chartSkeleton} />
        ) : (
          <div className={styles.chart}>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="20%">
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="label"
                  interval="preserveStartEnd"
                  minTickGap={24}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                />
                <YAxis
                  allowDecimals={metric !== "paidOrders"}
                  tickLine={false}
                  axisLine={false}
                  width={metric === "paidOrders" ? 32 : 56}
                  tickFormatter={(value: number) => (metric === "paidOrders" ? String(value) : `Rs ${Math.round(value).toLocaleString("en-IN")}`)}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                />
                <Tooltip
                  cursor={{ fill: "var(--accent)" }}
                  content={<ChartTip metric={metric} shown={shown} grain={data.grain} />}
                />
                {shown.map((c) => (
                  <Bar key={c.key} dataKey={c.key} stackId="c" fill={c.color} maxBarSize={28} isAnimationActive={false} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Channels side by side</h2>
        {!data ? (
          <Skeleton className={styles.chartSkeleton} />
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Channel</th>
                  <th className={styles.num}>Sent</th>
                  <th className={styles.num}>Delivered</th>
                  <th className={styles.num}>Clicked</th>
                  <th className={styles.num}>Paid orders</th>
                  <th className={styles.num}>Conversion</th>
                  <th className={styles.num}>Sales</th>
                  <th className={styles.num}>Spend</th>
                  <th className={styles.num}>Cost per order</th>
                  <th className={styles.num}>Take per Rs 1</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((row) => (
                  <tr key={row.key}>
                    <td>
                      <span className={styles.rowName}>
                        <span className={styles.swatch} style={{ background: row.color }} />
                        {row.label}
                        {switches && !switches[row.key] ? <span className={styles.offTag}>Off</span> : null}
                      </span>
                    </td>
                    <td className={styles.num}>{count(row.t.sent)}</td>
                    <td className={styles.num}>{pct(row.t.delivered, row.t.sent)}</td>
                    <td className={styles.num}>{pct(row.t.clicked, row.t.sent)}</td>
                    <td className={styles.num}>{count(row.t.paidOrders)}</td>
                    <td className={styles.num}>{pct(row.t.paidOrders, row.t.sent)}</td>
                    <td className={styles.num}>{inr(row.t.sales)}</td>
                    <td className={styles.num}>{inr(spendOf(row.t))}</td>
                    <td className={styles.num}>{perOrder(row.t)}</td>
                    <td className={styles.num}>{takePerRupee(row.t)}</td>
                  </tr>
                ))}
                <tr className={styles.totalRow}>
                  <td>All channels</td>
                  <td className={styles.num}>{count(data.all.sent)}</td>
                  <td className={styles.num}>{pct(data.all.delivered, data.all.sent)}</td>
                  <td className={styles.num}>{pct(data.all.clicked, data.all.sent)}</td>
                  <td className={styles.num}>{count(data.all.paidOrders)}</td>
                  <td className={styles.num}>{pct(data.all.paidOrders, data.all.sent)}</td>
                  <td className={styles.num}>{inr(data.all.sales)}</td>
                  <td className={styles.num}>{inr(spendOf(data.all))}</td>
                  <td className={styles.num}>{perOrder(data.all)}</td>
                  <td className={styles.num}>{takePerRupee(data.all)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <p className={styles.footnote}>
          Delivered, clicked and conversion are shares of messages sent. Take per Rs 1 is what Testkart keeps from those
          sales for every rupee spent. A WhatsApp message that failed and went out by email counts as email.
        </p>
      </section>
    </div>
  );
}
