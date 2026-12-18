import React,{useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Phone,Search} from "lucide-react";
import {Button} from "./Button";
import {sources,statuses,pageSize,getStoreTransactions,type InputType} from "../endpoints/teacher/store/transactions_POST.schema";
import s from "./StoreTransactions.module.css";

const date=new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",year:"numeric",hour:"numeric",minute:"2-digit"});
const price=new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:0,maximumFractionDigits:2});
const initial:InputType={source:"All",status:"All",search:"",page:1};
export function StoreTransactions({handle}:{handle:string}){
  const [filters,set]=useState(initial);
  const [draft,type]=useState("");
  const change=(patch:Partial<InputType>)=>set(prev=>({...prev,page:1,...patch}));
  const {data,isError,error,refetch,isFetching}=useQuery({
    queryKey:["teacher","store","transactions",handle,filters],
    queryFn:({signal})=>getStoreTransactions(filters,signal),retry:false,gcTime:0,refetchOnWindowFocus:true
  });
  const first=(filters.page-1)*pageSize;
  return <section className={s.panel} aria-label="Your orders">
    <form className={s.filters} onSubmit={e=>{e.preventDefault();change({search:draft.trim()})}}>
      <div className={s.search}>
        <input type="search" aria-label="Search by student, phone, product or order number" placeholder="Search orders" maxLength={80} value={draft} onChange={e=>{type(e.target.value);if(!e.target.value)change({search:""})}}/>
        <Button type="submit" size="sm" aria-label="Search transactions"><Search size={17}/></Button>
      </div>
      <select aria-label="Order source" value={filters.source} onChange={e=>change({source:e.target.value as InputType["source"]})}>
        <option value="All">All sources</option>{sources.map(v=><option key={v}>{v}</option>)}
      </select>
      <select aria-label="Order status" value={filters.status} onChange={e=>change({status:e.target.value as InputType["status"]})}>
        <option value="All">All statuses</option>{statuses.map(v=><option key={v}>{v}</option>)}
      </select>
    </form>
    {isError?<div role="alert">{error.message} <Button size="sm" variant="outline" onClick={()=>refetch()}>Retry</Button></div>:
     !data?<p role="status">Loading transactions…</p>:
     !data.rows.length?<div role="status">No matching orders. <Button size="sm" variant="outline" onClick={()=>{type("");set(initial)}}>Reset filters</Button></div>:<>
      <p className={s.note}>Order amounts cover your products only. Failed and pending amounts are unpaid. Times are in IST.</p>
      <table aria-label="Transactions" aria-busy={isFetching}>
        <thead><tr><th>Order</th><th>Student</th><th>Product</th><th>Source</th><th>Status</th><th>Amount</th></tr></thead>
        <tbody>{data.rows.map(r=><tr key={r.id}>
          <td data-label="Order"><div>#{r.id}<small>{date.format(new Date(r.placed))}</small></div></td>
          <td data-label="Student"><div><strong>{r.student}</strong>
            {r.phone?<a className={s.call} href={"tel:"+r.phone.replace(/[^+0-9]/g,"")} aria-label={"Call "+r.student+" at "+r.phone}><Phone size={14}/>{r.phone}</a>:<small>{data.contacts?"No verified phone":"Contact hidden"}</small>}
          </div></td>
          <td data-label="Product">{r.product}</td><td data-label="Source">{r.source}</td>
          <td data-label="Status"><span className={s.status} data-status={r.outcome}>{r.outcome}</span></td>
          <td data-label="Amount">{price.format(r.amount)}</td>
        </tr>)}</tbody>
      </table>
      <footer><span>{first+1}–{first+data.rows.length} of {data.total}</span>
        <Button variant="outline" size="sm" disabled={filters.page===1} onClick={()=>change({page:filters.page-1})}>Previous</Button>
        <Button variant="outline" size="sm" disabled={first+data.rows.length>=data.total} onClick={()=>change({page:filters.page+1})}>Next</Button>
      </footer>
    </>}
  </section>
}