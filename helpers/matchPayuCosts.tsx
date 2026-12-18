import type {Payment} from "../endpoints/admin/finance/payu-payments_GET.schema";
import type {Entry} from "../endpoints/admin/orders/payu-settlements_GET.schema";
export function matchPayuCosts(payments:Payment[],entries:Entry[]){
  const index=new Map<string,Set<number>>();
  function add(key:string|null,i:number){
    if(!key)return;
    if(!index.has(key))index.set(key,new Set());
    index.get(key)!.add(i);
  }
  payments.forEach((p,i)=>{add(p.ref,i);add(p.gateway,i)});
  const matches=new Map<number,{id:string;fee:number;tax:number}>();
  const invalid=new Set<number>(), owners=new Map<string,number>();
  for(const e of entries){
    if(e.action.toLowerCase()!=="capture"||e.status.toLowerCase()!=="captured"||!e.id)continue;
    const ids=new Set([...(index.get(e.ref)||[]),...(index.get(e.id)||[])]);
    if(ids.size!==1){ids.forEach(i=>invalid.add(i));continue}
    const [i]=ids,p=payments[i],prev=matches.get(i),owner=owners.get(e.id);
    const fee=Math.round(e.fees*100),tax=Math.round(e.tax*100);
    if(owner!==undefined&&owner!==i){invalid.add(owner);invalid.add(i)}
    owners.set(e.id,i);
    if((p.gateway&&p.gateway!==e.id)||Math.round(e.amount*100)!==p.amount||
      (prev&&(prev.id!==e.id||prev.fee!==fee||prev.tax!==tax)))invalid.add(i);
    matches.set(i,{id:e.id,fee,tax});
  }
  let count=0,fees=0,tax=0,gross=0,income=0,unknown=false;
  matches.forEach((m,i)=>{
    if(invalid.has(i))return;
    count++;fees+=m.fee;tax+=m.tax;gross+=payments[i].amount;
    income+=payments[i].income??0;
    if(payments[i].income==null)unknown=true;
  });
  return {count,fees,tax,gross,net:unknown?null:income-fees-tax};
}