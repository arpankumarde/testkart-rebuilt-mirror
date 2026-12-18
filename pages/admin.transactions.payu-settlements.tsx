import {usePayuLedger,syncLabel} from "../helpers/usePayuLedger";
import {difference} from "../helpers/payuSettlementData";
import React,{useState} from "react";
import {Helmet} from "react-helmet";
import {Link} from "react-router-dom";
import {useAdminAuth} from "../helpers/useAdminAuth";
import {hasAdminModule} from "../helpers/adminPermissions";
import {useQuery} from "@tanstack/react-query";
import {ChevronDown, ArrowLeft} from "lucide-react";
import {Button} from "../components/Button";
import {ConsolePageHeader} from "../components/ConsolePageHeader";
import {useIstDay} from "../helpers/useIstDay";
import {shiftCalendarDate} from "../helpers/istReporting";
import {loadPayuReport} from "../helpers/loadPayuReport";
import type {Settlement} from "../endpoints/admin/orders/payu-settlements_GET.schema";
import s from "./admin.transactions.payu-settlements.module.css";

const inr=new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"});
const money=(n:number)=>inr.format(n);
const date=(value:string)=>value.replace("T"," ").split(".")[0];
function Transfer({r}:{r:Settlement}){
  const [find,setFind]=useState("");
  const [action,setAction]=useState("");
  const rows=r.entries.filter(t=>(!action||t.action===action)&&[t.ref,t.id].join(" ").toLowerCase().includes(find.trim().toLowerCase()));
  return <details className={s.transfer}>
    <summary>
      <div><strong>{date(r.date)}</strong><small>UTR {r.utr||"unavailable"}</small></div>
      <div><small>Gross</small>{money(r.gross)}</div>
      <div><small>PayU fees</small>{money(r.fee+r.extraFee)}</div>
      <div><small>Tax</small>{money(r.tax+r.extraTax)}</div>
      <div><small>Refunds</small>{money(r.refund)}</div>
      <div><small>Net settled</small><strong>{money(r.net)}</strong></div>
      <ChevronDown size={18} aria-hidden="true"/>
    </summary>
    <section className={s.detail}>
      <strong>Settlement {r.id}</strong>
      {difference(r)!==0&&<p role="status">PayU’s net differs from the itemised amounts by {money(difference(r))}. Review this transfer against the PayU statement.</p>}
      <div className={s.breakdown}>
        {Object.entries({"Service fees":r.fee,"Additional fees":r.extraFee,"Service tax":r.tax,"Additional tax":r.extraTax,"Adjustments":r.adjustment,"Chargebacks":r.chargeback,"Refund reversals":r.refundReversal,"Chargeback reversals":r.chargebackReversal}).map(([name,n])=><div key={name}><small>{name}</small>{money(n)}</div>)}
      </div>
      <div className={s.filters}>
        <input aria-label="Transaction reference" placeholder="Search PayU or order ID" value={find} onChange={e=>setFind(e.target.value)}/>
        <select aria-label="Transaction type" value={action} onChange={e=>setAction(e.target.value)}><option value="">All entries</option>{Array.from(new Set(r.entries.map(t=>t.action))).map(a=><option key={a}>{a}</option>)}</select>
        <small>{rows.length} entries</small>
      </div>
      <div className={s.scroll}><table><thead><tr>{["Action","Transaction / PayU ID","Amount","Fees","Tax","Net"].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((t,i)=><tr key={i}>
        <td>{t.action}<small>{t.status}</small></td>
        <td>{t.ref||"—"}<small>{t.id} · {date(t.date)}</small></td>
        <td>{money(t.amount)}</td><td>{money(t.fees)}</td>
        <td>{money(t.tax)}{(t.cgst||t.sgst||t.igst)?<small>CGST {money(t.cgst)} · SGST {money(t.sgst)} · IGST {money(t.igst)}</small>:null}</td>
        <td>{t.net===null?"—":money(t.net)}</td>
      </tr>)}</tbody></table></div>
    </section>
  </details>
}
export default function PayuSettlements(){
  const today=useIstDay();
  const {authState}=useAdminAuth();
  const canViewOrders=authState.type==="authenticated"&&hasAdminModule(authState.admin.permissions,["transactions"]);
  const sync=usePayuLedger();
  const [range,setRange]=useState({from:shiftCalendarDate(today,-6),to:today});
  const [draft,setDraft]=useState(range);
  const [refundOnly,setRefundOnly]=useState(false);
  const [search,setSearch]=useState("");
  const valid=draft.from&&draft.to&&draft.from<=draft.to&&draft.to<=today&&draft.to<=shiftCalendarDate(draft.from,30);
  const apply=(from:string,to:string)=>{setRange({from,to});setDraft({from,to});setSearch("");setRefundOnly(false)};
  const query=useQuery({queryKey:["admin","payu-settlements",range],queryFn:({signal})=>loadPayuReport(range.from,range.to,signal),retry:false,staleTime:300000,refetchOnWindowFocus:true});
  const rows=(query.data?.rows??[]).filter(r=>(!refundOnly||r.refund||r.refundReversal)&&[r.utr,r.id].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  const sum=(fn:(r:Settlement)=>number)=>money(rows.reduce((v,r)=>v+fn(r),0));
  const gross=rows.reduce((total,r)=>total+Math.round(r.gross*100),0);
  const net=rows.reduce((total,r)=>total+Math.round(r.net*100),0);
  const metrics=[
    ["Gross payments",money(gross/100)],["Net settled",money(net/100)],["Gross − Net",money((gross-net)/100)],
    ["PayU fees",sum(r=>r.fee+r.extraFee)],
    ["Tax on fees",sum(r=>r.tax+r.extraTax)],["Refunds",sum(r=>r.refund)],["Adjustments",sum(r=>r.adjustment)],
    ["Chargebacks",sum(r=>r.chargeback)],["Reversals",sum(r=>r.refundReversal+r.chargebackReversal)]
  ];
  const span=Math.round((Date.parse(range.to)-Date.parse(range.from))/86400000)+1;
  return <main className={s.page}>
    <Helmet><title>PayU settlements · Testkart Admin</title></Helmet>
    {canViewOrders&&<Link className={s.back} to="/admin/transactions"><ArrowLeft size={16}/> Transactions</Link>}
    <ConsolePageHeader title="PayU settlements" description="Payments, deductions and net transfers reported by PayU. Dates follow settlement completion in IST."/>
    <form className={s.filters} onSubmit={e=>{e.preventDefault();if(valid)apply(draft.from,draft.to)}}>
      <label>From<input type="date" value={draft.from} max={today} onChange={e=>setDraft({...draft,from:e.target.value})}/></label>
      <label>Through<input type="date" value={draft.to} max={today} onChange={e=>setDraft({...draft,to:e.target.value})}/></label>
      <Button type="submit" disabled={!valid}>Apply dates</Button>
      <Button type="button" variant="outline" onClick={()=>apply(shiftCalendarDate(range.from,-span),shiftCalendarDate(range.from,-1))}>Previous</Button>
      <Button type="button" variant="outline" disabled={range.to>=today} onClick={()=>apply(shiftCalendarDate(range.to,1),shiftCalendarDate(range.to,span)>today?today:shiftCalendarDate(range.to,span))}>Next</Button>
      <Button type="button" variant="outline" onClick={()=>apply(today.slice(0,7)+"-01",today)}>This month</Button>
      {!valid&&<small role="alert">Select up to 31 days ending today or earlier.</small>}
    </form>
    <div className={s.filters}>
      <input aria-label="Search settlements" placeholder="Search UTR or settlement ID" value={search} onChange={e=>setSearch(e.target.value)}/>
      <label className={s.check}><input type="checkbox" checked={refundOnly} onChange={e=>setRefundOnly(e.target.checked)}/>With refunds or reversals</label>
    </div>
    <small>{range.from} – {range.to} · {query.isFetching?"Loading saved records…":query.isError?"Unable to refresh":rows.length+" settlements"} {query.data&&"· "+syncLabel(query.data.synced)} {sync.isError&&" · PayU update delayed. Showing saved data."} {query.data&&!query.data.complete&&" · Partial date coverage"}</small>
    {query.isError?<div role="alert" className={s.message}>{query.error.message} <Button variant="outline" onClick={()=>query.refetch()}>Retry</Button></div>:query.data?<>{rows.length?<>
      <div className={s.cards}>{metrics.map(([label,value])=><article key={label}><small>{label}</small><strong>{value}</strong></article>)}</div>
      <small>Gross − Net is the difference between gross payments and net settlements shown. It can include fees, tax, refunds, chargebacks, adjustments and reversals.</small>
      {rows.map(r=><Transfer r={r} key={r.id+"-"+r.utr}/>)}
    </>:<div className={s.message}>{query.data.rows.length?"No matching settlements.":query.data.complete?"No settlements for these dates.":"No saved transfers yet for these dates."}</div>}</>:<div role="status" className={s.message}>Loading settlement details…</div>}
  </main>
}