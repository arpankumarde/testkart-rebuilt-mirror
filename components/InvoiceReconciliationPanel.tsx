import React,{useState} from "react";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import {RefreshCw} from "lucide-react";
import {Button} from "./Button";
import {Input} from "./Input";
import {getInvoiceQueue,postReconcileInvoices,type InputType,type OutputType} from "../endpoints/admin/finance/reconcile-invoices_POST.schema";
import styles from "./InvoiceReconciliationPanel.module.css";

export function InvoiceReconciliationPanel(){
  const qc=useQueryClient();
  const [kind,setKind]=useState<"order"|"subscription">("order");
  const [id,setId]=useState("");
  const [result,setResult]=useState<OutputType|null>(null);
  const [recentResult,setRecentResult]=useState<OutputType|null>(null);
  const queue=useQuery({queryKey:["commissionInvoices","queue"],queryFn:getInvoiceQueue,staleTime:60000,refetchOnWindowFocus:false,retry:1});
  const q=queue.data;
  const total=q?q.commission+q.customer+q.subscription:0;
  const available=q?q.orders+q.subscriptions:0;
  const next=recentResult?.next;
  const fmt=(n:number)=>n.toLocaleString("en-IN");
  const mutation=useMutation({
    mutationFn:postReconcileInvoices,
    onSuccess:(data,input)=>{
      setResult(data);
      setRecentResult(input.mode==="recent"?data:null);
      if(!data.commissionIssued&&!data.creatorIssued&&!data.subscriptionsIssued)void queue.refetch();
      if(data.commissionIssued+data.creatorIssued+data.subscriptionsIssued>0){
        void qc.invalidateQueries({queryKey:["commissionInvoices"]});
      }
    }
  });
  const num=Number(id);
  const validId=/^\d+$/.test(id)&&Number.isInteger(num)&&num>0&&num<=2147483647;
  const run=(input:InputType)=>{mutation.reset();setResult(null);mutation.mutate(input);};
  return <section className={styles.panel} aria-label="Manual invoice reconciliation">
    <div className={styles.heading}><RefreshCw size={19}/><h2>Manual invoice reconciliation</h2></div>
    <p>Check missing documents from past payments. Only eligible transactions from the last 30 days can be reconciled here.</p>
    {queue.isPending?<p role="status">Counting missing documents…</p>:queue.isError?<p role="alert">Could not load counts. <Button variant="outline" onClick={()=>queue.refetch()}>Retry</Button></p>:q&&<>
      <div className={styles.stats} aria-live="polite">
        <div><b>{fmt(total)}</b><span>Missing documents</span></div>
        <div><b>{fmt(total-q.historical-q.blocked)}</b><span>Ready to reconcile</span></div>
        <div><b>{fmt(q.blocked)}</b><span>Billing or tax details needed</span></div>
        <div><b>{fmt(q.historical)}</b><span>Over 30 days · finance review</span></div>
      </div>
      <p className={styles.muted}>Missing by type · {fmt(q.commission)} commission · {fmt(q.customer)} customer · {fmt(q.subscription)} subscription</p>
      <p role="status">{!available?"No transactions are ready to reconcile.":next?
        `${fmt(recentResult?.remaining??0)} transactions left in this scan · ${recentResult?.batchesLeft} batch${recentResult?.batchesLeft===1?"":"es"} remaining`:
        `${fmt(available)} transactions to check · ${Math.ceil(Math.max(q.orders,q.subscriptions)/15)} batch${Math.max(q.orders,q.subscriptions)>15?"es":""}`}</p>
      <div className={styles.controls}>
        {available>0&&<Button disabled={mutation.isPending||queue.isFetching} onClick={()=>run(next?{mode:"recent",cursor:next}:{mode:"recent"})}>{mutation.isPending?"Reconciling…":next?"Next batch":"Reconcile recent invoices"}</Button>}
        <Button variant="outline" disabled={mutation.isPending||queue.isFetching} onClick={()=>{setRecentResult(null);setResult(null);void queue.refetch();}}>Refresh counts</Button>
      </div>
      {available>0&&<p className={styles.muted}>Each batch checks up to 15 orders and 15 subscription payments. One order can have multiple documents.</p>}
    </>}
    <form className={styles.target} onSubmit={e=>{e.preventDefault();if(validId&&!mutation.isPending)run({mode:kind,id:num});}}>
      <label>Transaction type<select value={kind} disabled={mutation.isPending} onChange={e=>setKind(e.target.value as "order"|"subscription")}><option value="order">Student order</option><option value="subscription">Teacher subscription</option></select></label>
      <label>{kind==="order"?"Order ID":"Subscription transaction ID"}<Input value={id} inputMode="numeric" placeholder="Enter numeric ID" disabled={mutation.isPending} onChange={e=>setId(e.target.value.replace(/\D/g,""))}/></label>
      <Button type="submit" variant="outline" disabled={!validId||mutation.isPending}>Reconcile ID</Button>
    </form>
    {mutation.isError&&<p role="alert" className={styles.error}>{mutation.error.message}</p>}
    {result&&<div role="status" className={styles.result}>
      <strong>Reconciliation result</strong>
      <div className={styles.stats}>
        <div><b>{result.ordersChecked+result.subscriptionsChecked}</b><span>Transactions checked</span></div>
        <div><b>{result.creatorIssued}</b><span>Customer documents issued</span></div>
        <div><b>{result.commissionIssued}</b><span>Commission invoices issued</span></div>
        <div><b>{result.subscriptionsIssued}</b><span>Subscription invoices issued</span></div>
        <div><b>{result.noNewDocuments}</b><span>No new document</span></div>
        <div><b>{result.failures.length}</b><span>Failed checks</span></div>
      </div>
      <p className={styles.muted}>No new document means already issued, outside the review window, not eligible, or verification/classification is incomplete. No balance or payment is changed.</p>
      {result.failures.length>0&&<p className={styles.error}>Retry these IDs individually: {result.failures.map(f=>f.kind+" #"+f.id).join(", ")}.</p>}
      {mutation.variables?.mode==="recent"&&!result.next&&<p className={styles.muted}>Reached the end of this recent transaction scan.</p>}
    </div>}
  </section>;
}