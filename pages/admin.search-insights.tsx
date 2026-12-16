import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ConsolePageHeader } from "../components/ConsolePageHeader";
import { DailyChart, formatCount, formatDay, RankedReport, ReportControls, ReportKpis, ReportNotice } from "../components/AdminTrafficReport";
import { getSearchReport } from "../endpoints/admin/analytics/search_GET.schema";
import styles from "./admin.search-insights.module.css";

export default function AdminSearchInsights() {
  const [days,setDays] = useState(30);
  const report = useQuery({queryKey:["admin-search-insights",days], queryFn:()=>getSearchReport(days), staleTime: 10_000, retry:false, refetchOnMount:"always", refetchOnWindowFocus:"always", refetchInterval:false});
  const { refetch } = report;
  useEffect(() => {
    const update = () => { if (document.visibilityState === "visible") void refetch(); };
    window.addEventListener("search-demand-updated", update);
    let channel: BroadcastChannel | null = null;
    try { if (typeof BroadcastChannel !== "undefined") channel = new BroadcastChannel("tk-search-demand-report"); } catch { /* Refresh button remains available. */ }
    if (channel) channel.onmessage = update;
    return () => { window.removeEventListener("search-demand-updated", update); channel?.close(); };
  }, [refetch]);
  const data = report.data;
  return <main className={styles.page}>
    <ConsolePageHeader title="Search insights" description="Understand what visitors are looking for across public search bars.">
      <ReportControls days={days} options={[7,30,90]} onChange={setDays} refresh={()=>void report.refetch()} fetching={report.isFetching} updatedAt={report.dataUpdatedAt}/>
    </ConsolePageHeader>
    <ReportNotice><strong>Privacy-friendly search demand.</strong> Counts submitted searches, selected suggestions and settled searches on public catalogue and resource pages, not individual keystrokes. Educational topics are grouped automatically; no raw search text, student details or browsing histories are stored. Even one recorded search is included.</ReportNotice>
    {report.isPending ? <ReportNotice>Loading search insights…</ReportNotice> : report.isError ? <ReportNotice>Unable to load search insights. Use Refresh to try again.</ReportNotice> : data && <>
      <ReportKpis items={[
        {label:"Recorded searches",value:formatCount(data.total),note:"Public search submissions"},
        {label:"Reported topics",value:formatCount(data.topics.length),note:"Up to 100 topics"},
        {label:"Unlisted volume",value:formatCount(data.hidden),note:"Beyond the report limit"},
      ]}/>
      {data.firstDay ? null : <ReportNotice><strong>Collection has just started.</strong> New searches appear as anonymous batches arrive. Historical search queries were not recorded by this collector.</ReportNotice>}
      <DailyChart title="Search activity" entries={data.daily} metric="searches"/>
      <RankedReport title="Top search topics" description={data.firstDay ? `Recorded since ${formatDay(data.firstDay)} in the selected period (IST).` : "Common educational searches will appear here."} label="Search topic" metric="Searches" rows={data.topics.map(x=>({name:x.topic,count:x.count}))} empty="No searches have been recorded in this period yet."/>
    </>}
  </main>;
}
