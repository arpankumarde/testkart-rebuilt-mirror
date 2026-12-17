import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Info, RefreshCw, ChevronDown } from "lucide-react";
import { Button } from "../components/Button";
import { ConsolePageHeader } from "../components/ConsolePageHeader";
import { DailyChart, formatCount, RankedReport, ReportKpis, ReportNotice } from "../components/AdminTrafficReport";
import { getSearchReport } from "../endpoints/admin/analytics/search_GET.schema";
import { fillSearchReportDays, istCalendarDate, searchReportPreset, shiftCalendarDate, validateSearchReportRange, type SearchReportPreset, type SearchReportRange } from "../helpers/searchReportDateRange";
import styles from "./admin.search-insights.module.css";

const presets: { value: SearchReportPreset; label: string }[] = [
  { value: "today", label: "Today" }, { value: "yesterday", label: "Yesterday" },
  { value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }, { value: "90", label: "Last 90 days" },
];
const formatDate = (date: string) => new Date(date + "T12:00:00Z").toLocaleDateString("en-IN", {day: "numeric", month: "short", year: "numeric", timeZone: "UTC"});

export default function AdminSearchInsights() {
  const [preset, setPreset] = useState<SearchReportPreset | "custom">("today");
  const [customRange, setCustomRange] = useState<SearchReportRange>(() => searchReportPreset("today"));
  const [customOpen, setCustomOpen] = useState(false);
  const [draft, setDraft] = useState<SearchReportRange>(() => searchReportPreset("today"));
  const range = preset === "custom" ? customRange : searchReportPreset(preset);
  const today = istCalendarDate();
  const earliest = shiftCalendarDate(today, -89);
  const draftError = validateSearchReportRange(draft);
  const report = useQuery({
    queryKey: ["admin-search-insights", range.startDate, range.endDate],
    queryFn: () => getSearchReport(range),
    staleTime: 10_000, retry: false, refetchOnMount: "always", refetchOnWindowFocus: "always", refetchInterval: false,
  });
  const { refetch } = report;
  useEffect(() => {
    const update = () => { if (document.visibilityState === "visible") void refetch(); };
    window.addEventListener("search-demand-updated", update);
    let channel: BroadcastChannel | null = null;
    try { if (typeof BroadcastChannel !== "undefined") channel = new BroadcastChannel("tk-search-demand-report"); } catch { /* Refresh remains available. */ }
    if (channel) channel.onmessage = update;
    return () => { window.removeEventListener("search-demand-updated", update); channel?.close(); };
  }, [refetch]);
  const data = report.data;
  const dateLabel = range.startDate === range.endDate ? formatDate(range.startDate) : formatDate(range.startDate) + " – " + formatDate(range.endDate);
  const applyCustom = () => {
    if (draftError) return;
    setCustomRange(draft);
    setPreset("custom");
    setCustomOpen(false);
  };
  return <main className={styles.page}>
    <ConsolePageHeader title="Search insights" description="See the educational phrases visitors search for on Testkart.">
      <Button variant="outline" size="sm" disabled={report.isFetching} onClick={() => void report.refetch()}>
        <RefreshCw size={15} className={report.isFetching ? styles.spin : undefined}/> Refresh
      </Button>
    </ConsolePageHeader>
    <section className={styles.datePanel} aria-label="Date filters">
      <div className={styles.dateRow}>
        <div className={styles.presetGroup} role="group" aria-label="Date range">
          {presets.map(option => <button key={option.value} type="button" aria-pressed={preset === option.value && !customOpen}
            className={preset === option.value && !customOpen ? styles.activePreset : styles.preset}
            onClick={() => { setPreset(option.value); setCustomOpen(false); }}>{option.label}</button>)}
          <button type="button" aria-expanded={customOpen} aria-pressed={preset === "custom" || customOpen}
            className={preset === "custom" || customOpen ? styles.activePreset : styles.preset}
            onClick={() => { if (!customOpen) setDraft(range); setCustomOpen(!customOpen); }}><CalendarDays size={15}/> Custom <ChevronDown size={13}/></button>
        </div>
        <span className={styles.dateLabel}>{dateLabel} <span className={styles.muted}>IST</span></span>
      </div>
      {customOpen && <form className={styles.customForm} onSubmit={e => { e.preventDefault(); applyCustom(); }}>
        <label className={styles.dateField}>Start date<input type="date" required min={earliest} max={today} value={draft.startDate} onChange={e => setDraft(previous => ({ ...previous, startDate: e.target.value }))}/></label>
        <label className={styles.dateField}>End date<input type="date" required min={draft.startDate && draft.startDate >= earliest ? draft.startDate : earliest} max={today} value={draft.endDate} onChange={e => setDraft(previous => ({ ...previous, endDate: e.target.value }))}/></label>
        <div className={styles.customActions}><Button type="button" variant="outline" size="sm" onClick={() => setCustomOpen(false)}>Cancel</Button><Button type="submit" size="sm" disabled={!!draftError}>Apply</Button></div>
        <span className={styles.rangeHint} role={draftError ? "alert" : undefined}>{draftError ?? "Search history is available for up to 90 days."}</span>
      </form>}
    </section>
    {report.isPending ? <ReportNotice>Loading search insights…</ReportNotice> : report.isError ? <ReportNotice>Unable to load search insights. Select a valid date range or use Refresh.</ReportNotice> : data && <>
      <ReportKpis items={[
        {label: "Total searches", value: formatCount(data.total)},
        {label: "Search phrase volume", value: formatCount(data.queryTotal)},
        {label: "Grouped searches", value: formatCount(data.groupedTotal)},
      ]}/>
      <RankedReport key={range.startDate + range.endDate} compact title="Top search queries" description={data.hidden > 0 ? formatCount(data.hidden) + " searches outside the top 100 queries." : undefined}
        label="Search query" metric="Searches" rows={data.queries.map(x => ({name: x.query, count: x.count}))}
        empty="No educational search phrases recorded in this date range."/>
      {data.days > 1 && <DailyChart title="Daily searches" entries={fillSearchReportDays(range, data.daily)} metric="searches"/>}
      {data.groupedTotal > 0 && <details className={styles.grouped}>
        <summary>Grouped search topics <span className={styles.groupedCount}>{formatCount(data.groupedTotal)} searches <ChevronDown size={16}/></span></summary>
        <RankedReport compact title="Grouped topics" description="Older data and privacy-filtered searches, not the original phrases." label="Search topic" metric="Searches"
          rows={data.topics.map(x => ({name: x.topic, count: x.count}))} empty="No grouped searches in this period."/>
      </details>}
      <p className={styles.privacy}><Info size={15}/> Anonymous daily counts of submitted and settled educational searches. Capitalization and spacing are normalized; potentially personal or unrecognized text is excluded from the phrase report. Earlier exact queries cannot be recovered.</p>
    </>}
  </main>;
}