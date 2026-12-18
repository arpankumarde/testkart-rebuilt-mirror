import type {Month} from "../endpoints/admin/finance/trends_GET.schema";
export type Grain='MoM'|'QoQ'|'YoY';
export function periods(rows:Month[],grain:Grain){
 const groups=new Map<string,Month[]>();
 for(const row of rows){
  const [year,m]=row.month.split('-').map(Number);
  const label=grain==='YoY'?String(year):grain==='QoQ'?'Q'+Math.ceil(m/3)+' '+year:new Date(Date.UTC(year,m-1)).toLocaleDateString('en-GB',{month:'short',year:'2-digit',timeZone:'UTC'});
  const group=groups.get(label)??[];
  group.push(row);groups.set(label,group);
 }
 const result=Array.from(groups,([label,months])=>{
  const sum=(k:'products'|'subscriptions'|'sponsorship'|'refunds'|'purchases')=>months.reduce((s,r)=>s+Math.round(r[k]*100),0)/100;
  const products=sum('products'),subscriptions=sum('subscriptions'),sponsorship=sum('sponsorship');
  return {label,products,subscriptions,sponsorship,mrr:months[months.length-1].mrr,total:Math.round((products+subscriptions+sponsorship)*100)/100,purchases:sum('purchases'),refunds:sum('refunds'),partial:months.length!==({MoM:1,QoQ:3,YoY:12}[grain])||months.at(-1)===rows.at(-1)};
 });
 return result.map((r,i)=>{
  const previous=result[i-1];
  return {...r,growth:!r.partial&&previous&&!previous.partial&&previous.total>0?(r.total/previous.total-1)*100:null};
 });
}

export function comparableGrowth(rows:Month[],grain:Grain){
 const series=periods(rows,grain);
 const i=series.length-2;
 if(i>=1 && series[i].growth!==null)return {change:series[i].growth,caption:series[i].label+' vs '+series[i-1].label};
 if(grain!=='YoY'||rows.length<13)return null;
 const current=rows[rows.length-1].month.slice(0,4);
 const pairs=rows.slice(0,-1).map((r,j)=>({r,prev:rows[j-12]})).filter(p=>p.prev&&p.r.month.startsWith(current));
 if(!pairs.length)return null;
 const sum=(m:Month)=>m.products+m.subscriptions+m.sponsorship;
 const prev=pairs.reduce((v,p)=>v+sum(p.prev),0);
 const total=pairs.reduce((v,p)=>v+sum(p.r),0);
 return prev>0?{change:(total/prev-1)*100,caption:pairs[0].r.month+' to '+pairs[pairs.length-1].r.month+' vs the same months last year'}:null;
}