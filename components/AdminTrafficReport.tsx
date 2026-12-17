import { useMemo, useState } from "react";
import { Button } from "./Button";
import { RefreshCw, Search, ArrowUpRight, BarChart3 } from "lucide-react";
import styles from "./AdminTrafficReport.module.css";

export const formatCount = (n: number) => n.toLocaleString("en-IN");
export const formatDay = (day: string) => day ? new Date(day + "T12:00:00Z").toLocaleDateString("en-IN", {day:"numeric", month:"short", timeZone:"UTC"}) : "—";

export function ReportControls({ days, options, onChange, refresh, fetching, updatedAt }: {
  days: number; options: number[]; onChange: (n: number) => void;
  refresh: () => void; fetching: boolean; updatedAt?: number;
}) {
  return <div className={styles.controls}>
    {updatedAt ? <span className={styles.muted}>Loaded {new Date(updatedAt).toLocaleTimeString("en-IN", {hour:"numeric", minute:"2-digit"})}</span> : null}
    <select aria-label="Date range" value={days} onChange={e => onChange(Number(e.target.value))}>
      {options.map(value => <option key={value} value={value}>Last {value} days</option>)}
    </select>
    <Button variant="outline" size="sm" onClick={refresh} disabled={fetching}><RefreshCw size={14} className={fetching ? styles.spin : ""} /> Refresh</Button>
  </div>;
}
export function ReportKpis({ items }: { items: {label: string; value: string; note?: string}[] }) {
  return <div className={styles.kpis}>{items.map(item => <div className={styles.kpi} key={item.label}>
    <span>{item.label}</span><strong>{item.value}</strong>{item.note && <small>{item.note}</small>}
  </div>)}</div>;
}
export function DailyChart({ title, entries, metric }: {title: string; entries: {date:string; count:number}[]; metric: string}) {
  const max = Math.max(1, ...entries.map(e=>e.count));
  return <section className={styles.panel}>
    <div className={styles.panelTitle}><h2>{title}</h2><span className={styles.muted}>{metric} by day</span></div>
    {!entries.length ? <div className={styles.empty}><BarChart3 size={25}/><p>No activity recorded yet.</p></div> :
    <>
      <div className={styles.chart} role="img" aria-label={entries.map(e=>`${formatDay(e.date)}: ${formatCount(e.count)} ${metric}`).join(", ")}>
        {entries.map(e => <div key={e.date} className={styles.chartColumn} title={`${formatDay(e.date)}: ${formatCount(e.count)} ${metric}`}>
          <div className={styles.chartBar} style={{height: `${Math.max(0, e.count/max*100)}%`}} />
        </div>)}
      </div>
      <div className={styles.axis}><span>{formatDay(entries[0].date)}</span><span>{formatDay(entries[entries.length-1].date)}</span></div>
    </>}
  </section>;
}
export function RankedReport({title, description, rows, label, metric, pathRows=false, compact=false, empty}: {
 title:string; description?:string; rows: {name:string; count:number}[];
 label:string; metric:string; pathRows?:boolean; compact?:boolean; empty:string;
}) {
  const [filter,setFilter] = useState("");
  const [showAll,setShowAll] = useState(false);
  const filtered = useMemo(() => rows.filter(row=>row.name.toLowerCase().includes(filter.trim().toLowerCase())), [rows,filter]);
  const max = Math.max(1,...filtered.map(row=>row.count));
  return <section className={styles.panel}>
    <div className={styles.panelTitle}><div><h2>{title}</h2>{description && <p>{description}</p>}</div>
      <label className={styles.filter}><Search size={15}/><input value={filter} placeholder={`Filter ${label.toLowerCase()}`} onChange={e=>{setFilter(e.target.value);setShowAll(false)}} aria-label={`Filter ${label}`}/></label>
    </div>
    {!filtered.length ? <div className={styles.empty}>{filter ? "No matching entries." : empty}</div> :
      <div className={styles.tableWrap}><table className={styles.table}>
      <thead><tr>{!compact && <th scope="col">#</th>}<th scope="col" className={compact ? styles.compactQuery : undefined}>{label}</th><th scope="col" className={compact ? styles.compactCount : undefined}>{metric}</th>{!compact && <th scope="col" className={styles.relative}>Relative volume</th>}</tr></thead>
      <tbody>{filtered.slice(0,showAll ? 100 : 15).map((row,i)=><tr key={row.name}>
        {!compact && <td>{i+1}</td>}<td className={compact ? styles.compactQuery : undefined}>{pathRows && /^\/(?:mock-test|study-notes|course|bundles|expert)(?:\/|$)/.test(row.name) && !/[\\?#]/.test(row.name) ?
        <a href={row.name} target="_blank" rel="noopener noreferrer">{row.name}<ArrowUpRight size={13}/></a> : row.name}</td>
        <td className={compact ? styles.compactCount : styles.number}>{formatCount(row.count)}</td>{!compact && <td className={styles.relative}><div className={styles.track}><div style={{width:`${row.count/max*100}%`}}/></div></td>}
      </tr>)}</tbody></table></div>}
    {filtered.length>15 && <div className={styles.footer}><Button variant="outline" size="sm" onClick={()=>setShowAll(v=>!v)}>{showAll?"Show top 15":`Show all ${filtered.length}`}</Button></div>}
  </section>;
}
export function ReportNotice({ children }: { children: React.ReactNode }) {return <div className={styles.notice}>{children}</div>;}
