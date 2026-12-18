import React,{useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {ResponsiveContainer,AreaChart,Area,BarChart,Bar,CartesianGrid,XAxis,YAxis,Tooltip} from "recharts";
import {getFinanceTrends} from "../endpoints/admin/finance/trends_GET.schema";
import {periods,comparableGrowth,type Grain} from "../helpers/financeTrendPeriods";
import s from "./AdminFinanceTrends.module.css";

const money=(n:number)=>"₹"+n.toLocaleString("en-IN",{maximumFractionDigits:2});
const axis=(n:number)=>"₹"+n.toLocaleString('en-IN',{notation:'compact',maximumFractionDigits:1});
const pct=(n:number)=> (n>0?'+':'')+n.toFixed(1)+'%';
const tooltip={borderRadius:12,background:'var(--surface)',border:'1px solid var(--border)',fontSize:13};
const channels=[['products','Product sales','#d4692c'],['subscriptions','Subscriptions','#386ab3'],['sponsorship','Sponsorship fees','#16836d']] as const;
function Stat({label,value,note}:{label:string;value:string;note:string}){
 return <div className={s.stat}><span>{label}</span><strong>{value}</strong><small>{note}</small></div>
}
export function AdminFinanceTrends(){
 const [grain,setGrain]=useState<Grain>('MoM');
 const {data,isPending,isError,refetch}=useQuery({queryKey:['admin','finance','trends-v1'],queryFn:getFinanceTrends,staleTime:300000,retry:1});
 if(isPending)return <p role="status">Loading sales and subscription history…</p>;
 if(isError||!data)return <div role="alert">Finance trends unavailable. <button onClick={()=>void refetch()}>Retry</button></div>;
 const now=data.at(-1);
 if(!now)return <p>No recorded sales yet.</p>;
 const monthly=periods(data,'MoM');
 const history=data.map((m,i)=>({...m,label:monthly[i].label,arr:m.mrr*12}));
 const series=periods(data,grain);
 const last=series[series.length-1];
 const compare=comparableGrowth(data,grain);
 const recent=series.slice(-12);
 return <>
 <section className={s.section}>
  <header className={s.header}><h2>Subscription analytics</h2><small>Current position · {monthly.at(-1)?.label}</small></header>
  <div className={s.stats}>
   <Stat label="Paid subscriptions" value={String(now.paid)} note={now.introductory+' on ₹1 offers'}/>
   <Stat label="Auto-renew enabled" value={now.renewing+' / '+now.paid} note="Among paid subscriptions"/>
   <Stat label="Expiring in 30 days" value={String(now.expiring)} note="Auto-renew off"/>
   <Stat label="Monthly revenue per plan" value={now.paid?money(now.mrr/now.paid):'—'} note="Estimated MRR ÷ paid plans"/>
  </div>
  <div className={s.charts}>
   {(['mrr','arr'] as const).map(k=>{
    const annual=k==='arr',color=annual?'#386ab3':'#b55420';
    const label=annual?'Annual recurring revenue (ARR)':'Monthly recurring revenue (MRR)';
    return <div key={k} className={s.panel}>
     <span>{label} · est.</span><strong>{money(annual?now.mrr*12:now.mrr)}</strong>
     <div className={s.plot} role="img" aria-label={label+' by month'}>
      <ResponsiveContainer width="100%" height="100%"><AreaChart data={history.slice(-12)} margin={{right:18,top:12}}>
       <CartesianGrid vertical={false} strokeDasharray="3 5" stroke="var(--border)"/>
       <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} fontSize={11}/>
       <YAxis tickFormatter={axis} axisLine={false} tickLine={false} width={57} fontSize={11}/>
       <Tooltip contentStyle={tooltip} formatter={v=>money(Number(v))}/>
       <Area dataKey={k} name={k.toUpperCase()} type="linear" fill={color} fillOpacity={.09} stroke={color} strokeWidth={2.5} dot={{r:3}} isAnimationActive={false}/>
      </AreaChart></ResponsiveContainer>
     </div>
    </div>
   })}
  </div>
  <p>Month-end estimates use the latest completed payment for each paid term, including manual renewals. ₹1 offers count as one month. Quarterly and yearly payments are divided by 3 and 12. ARR is MRR × 12. {now.missing>0&&<b>Excluded {now.missing} active {now.missing===1?'plan':'plans'} without a linked payment.</b>}</p>
 </section>
 <section className={s.section}>
  <header className={s.header}><h2>Sales growth</h2>
   <div className={s.switcher} role="group" aria-label="Sales period">{(['MoM','QoQ','YoY'] as Grain[]).map(g=><button key={g} aria-pressed={grain===g} onClick={()=>setGrain(g)}>{g}</button>)}</div>
  </header>
  <div className={s.panel}>
   <span>{last.label} · to date</span><strong>{money(last.total)}</strong>
   <p>{compare?<><b>{pct(compare.change)}</b> {compare.caption}</>:'No comparable completed period yet.'}</p>
   <div className={s.sales} role="img" aria-label="Sales by channel and period">
    <ResponsiveContainer width="100%" height="100%"><BarChart data={recent} margin={{right:8,top:10}}>
     <CartesianGrid vertical={false} strokeDasharray="3 5" stroke="var(--border)"/>
     <XAxis dataKey="label" fontSize={11} minTickGap={16} axisLine={false} tickLine={false}/>
     <YAxis tickFormatter={axis} fontSize={11} width={62} axisLine={false} tickLine={false}/>
     <Tooltip contentStyle={tooltip} formatter={v=>money(Number(v))} labelFormatter={l=>{const r=recent.find(x=>x.label===l);return r?r.label+(r.partial?' (partial)':'')+' · '+money(r.total):String(l)}}/>
     {channels.map(([k,label,color])=><Bar key={k} stackId="sales" dataKey={k} name={label} fill={color} maxBarSize={68} isAnimationActive={false}/>)}
    </BarChart></ResponsiveContainer>
   </div>
   <div className={s.legend}>{channels.map(([k,label,color])=><span key={k}><i style={{background:color}}/>{label}</span>)}</div>
  </div>
  <div className={s.stats}>
   <Stat label="Paid product orders" value={last.purchases.toLocaleString('en-IN')} note={last.label+' to date'}/>
   <Stat label="Average order value" value={last.purchases?money(last.products/last.purchases):'—'} note="Product sales only"/>
   <Stat label="Refunds issued" value={money(last.refunds)} note="Orders and subscriptions"/>
   <Stat label="Subscription share" value={last.total?(last.subscriptions/last.total*100).toFixed(1)+'%':'—'} note="Of total sales"/>
  </div>
  <details className={s.details}><summary>View all periods and growth rates</summary>
   <div className={s.scroll}><table><thead><tr>{['Period','Products','Subscriptions','Sponsorship fees','Total sales',grain,'MRR','ARR'].map(h=><th key={h}>{h}</th>)}</tr></thead>
   <tbody>{series.slice().reverse().map(r=><tr key={r.label}><th>{r.label}{r.partial?' (partial)':''}</th><td>{money(r.products)}</td><td>{money(r.subscriptions)}</td><td>{money(r.sponsorship)}</td><td>{money(r.total)}</td><td>{r.growth===null?'—':pct(r.growth)}</td><td>{money(r.mrr)}</td><td>{money(r.mrr*12)}</td></tr>)}</tbody></table></div>
  </details>
  <p>Charts use the latest 12 periods in IST, independent of the date filter above. Product sales include all completed order types after discounts. Refunded orders and subscriptions are excluded from sales. Sponsorships contribute only their fees. Growth rates compare complete periods.</p>
 </section>
 </>;
}