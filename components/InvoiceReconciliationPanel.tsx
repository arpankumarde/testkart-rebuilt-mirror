import React,{useState} from "react";
import {useMutation,useQueryClient} from "@tanstack/react-query";
import {RefreshCw} from "lucide-react";
import {Button} from "./Button";
import {Input} from "./Input";
import {postReconcileInvoices,type InputType,type OutputType} from "../endpoints/admin/finance/reconcile-invoices_POST.schema";
import styles from "./InvoiceReconciliationPanel.module.css";

export function InvoiceReconciliationPanel(){
  const qc=useQueryClient();
  const [kind,setKind]=useState<"order"|"subscription">("order");
  const [id,setId]=useState("");
  const [result,setResult]=useState<OutputType|null>(null);
  const [recentResult,setRecentResult]=useState<OutputType|null>(null);
  const mutation=useMutation({
    mutationFn:postReconcileInvoices,
    onSuccess:(data,input)=>{
      setResult(data);
      if(input.mode==="recent")setRecentResult(data);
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
    <p>New eligible payments issue invoices automatically. Use this tool to recover missing invoices after billing verification or a processing error, without running a continuous recovery job.</p>
    <div className={styles.controls}>
      <Button disabled={mutation.isPending} onClick={()=>{setRecentResult(null);run({mode:"recent"});}}>{mutation.isPending?"Reconciling…":"Reconcile recent invoices"}</Button>
      {recentResult?.next&&<Button variant="outline" disabled={mutation.isPending} onClick={()=>run({mode:"recent",cursor:recentResult.next!})}>Next batch</Button>}
    </div>
    <p className={styles.muted}>Checks the last 30 days, at most 15 orders and 15 subscription payments per click. Older missing invoices require separate finance review.</p>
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