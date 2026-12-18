import React from "react";
import {Link} from "react-router-dom";
import {useQuery} from "@tanstack/react-query";
import {useIstDay} from "../helpers/useIstDay";
import {useAdminAuth} from "../helpers/useAdminAuth";
import {hasAdminModule} from "../helpers/adminPermissions";
import {usePayuLedger,syncLabel} from "../helpers/usePayuLedger";
import type {OutputType} from "../endpoints/admin/finance/payu-payments_GET.schema";
import styles from "./AdminPayuCosts.module.css";

const money=(value:number)=>"₹"+(value/100).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
export function AdminPayuCosts({period,startDate,endDate}:{period:string;startDate?:string;endDate?:string}){
  const {authState}=useAdminAuth();
  const today=useIstDay();

  const sync=usePayuLedger();
  const canView=authState.type==="authenticated"&&hasAdminModule(authState.admin.permissions,["transactions"]);
  const valid=period!=="custom"||!!(startDate&&endDate&&startDate<=endDate);
  const query=new URLSearchParams({period});
  if(period==="custom"&&startDate&&endDate){query.set("startDate",startDate);query.set("endDate",endDate)}
  const {data:totals,isError}=useQuery<OutputType>({queryKey:["admin","payu-costs",query.toString(),today],enabled:valid,staleTime:60_000,refetchOnWindowFocus:true,
    queryFn:async({signal})=>{
      const response=await fetch("/_api/admin/finance/payu-payments?"+query,{signal,cache:"no-store"});
      if(!response.ok)throw Error("Unable to read recorded costs");
      return response.json();
    }});
  if(!valid)return null;
  return <section className={styles.panel}>
    <div className={styles.heading}><h2>PayU costs by payment date</h2>
    {canView&&<Link to="/admin/transactions/payu-settlements">View bank settlements</Link>}</div>
    <p>Later settlements count against the original payment date (IST). {totals&&syncLabel(totals.synced)}{sync.isError&&" · PayU update delayed. Showing saved data."}</p>
    {isError&&<p role="alert">Unable to load saved costs.</p>}
    {!totals&&!isError&&<p>Loading saved costs…</p>}
    {totals&&<div aria-live="polite">
      {!totals.total?<strong>No eligible PayU payments.</strong>:<>
        <strong>{totals.count} of {totals.total} payments matched · {money(totals.gross)} in matched sales and subscriptions</strong>
        {totals.total>totals.count&&<p>{totals.total-totals.count} unmatched. Their costs and earnings are excluded.</p>}
        {totals.count>0&&<dl className={styles.metrics}>
          <div><dt>Processing fees</dt><dd>{money(totals.fees)}</dd></div>
          <div><dt>GST on fees</dt><dd>{money(totals.tax)}</dd></div>
          <div><dt>Total PayU costs</dt><dd>{money(totals.fees+totals.tax)}</dd></div>
          <div><dt>Testkart after PayU costs</dt><dd>{totals.net===null?"Unavailable":money(totals.net)}</dd></div>
        </dl>}
        <p>Matched commission and subscription amounts less PayU fees and tax. Excludes sponsored orders, refunded payments, adjustments and other expenses.{totals.net===null?" Some commissions are missing.":""}</p>
      </>}
    </div>}
  </section>;
}