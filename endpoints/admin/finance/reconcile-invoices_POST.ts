import superjson from "superjson";
import { sql } from "kysely";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { hasAdminModule } from "../../../helpers/adminPermissions";
import { json } from "../../../helpers/commissionInvoiceApi";
import { reconcileOneSubscriptionInvoice } from "../../../helpers/invoiceNumbering";
import { schema, type OutputType } from "./reconcile-invoices_POST.schema";
import {invoiceQueue} from "../../../helpers/commissionInvoiceServer";

// The request is deliberately bounded. No background task or recursive page walk.
const BATCH=15;
export async function handle(request:Request){
  try {
    const admin=await getAdminServerSessionOrThrow(request);
    if(!hasAdminModule(admin.permissions,["finance"]))return json({error:"Forbidden"},403);
    const input=schema.safeParse(superjson.parse(await request.text()));
    if(!input.success)return json({error:"Invalid reconciliation request."},400);
    const v=input.data;
    const out:OutputType={ordersChecked:0,subscriptionsChecked:0,commissionIssued:0,creatorIssued:0,subscriptionsIssued:0,noNewDocuments:0,failures:[],next:null};
    let orders:number[]=[];
    let subscriptions:number[]=[];
    if(v.mode==="order")orders=[v.id];
    else if(v.mode==="subscription")subscriptions=[v.id];
    else {
      const queue=await invoiceQueue(v.cursor);
      orders=queue.orders;
      subscriptions=queue.subscriptions;
      out.remaining=Math.max(0,queue.summary.orders-BATCH)+Math.max(0,queue.summary.subscriptions-BATCH);
      out.batchesLeft=Math.max(0,Math.ceil(Math.max(queue.summary.orders,queue.summary.subscriptions)/BATCH)-1);
      const ordersBefore=orders.length>BATCH?orders[BATCH-1]:null;
      const subscriptionsBefore=subscriptions.length>BATCH?subscriptions[BATCH-1]:null;
      if(ordersBefore!==null||subscriptionsBefore!==null)out.next={ordersBefore,subscriptionsBefore};
      orders=orders.slice(0,BATCH);
      subscriptions=subscriptions.slice(0,BATCH);
    }
    for(const id of orders){
      out.ordersChecked++;
      try{
        // Same guarded, idempotent issuance functions as payment processing.
        // No payment capture, PDF rendering or email sending here.
        const r=await sql<{commission:number;creator:number}>`
          SELECT tk_issue_automatic_commission(id) AS commission,
                 tk_issue_creator_invoices(id) AS creator
          FROM orders WHERE id=${id} AND status='completed' AND total_amount>0
          AND refunded_at IS NULL AND gateway_env IS DISTINCT FROM 'sandbox'
          AND coalesce(paid_at,created_at)>=now()-interval '30 days'
        `.execute(db);
        const commission=Number(r.rows[0]?.commission||0),creator=Number(r.rows[0]?.creator||0);
        out.commissionIssued+=commission;
        out.creatorIssued+=creator;
        if(!commission&&!creator)out.noNewDocuments++;
      }catch(error){
        console.error("Manual invoice reconciliation: order",id,error);
        out.failures.push({kind:"order",id});
      }
    }
    for(const id of subscriptions){
      out.subscriptionsChecked++;
      try{
        if(await reconcileOneSubscriptionInvoice(id))out.subscriptionsIssued++;
        else out.noNewDocuments++;
      }catch(error){
        console.error("Manual invoice reconciliation: subscription",id,error);
        out.failures.push({kind:"subscription",id});
      }
    }
    console.log("Manual invoice reconciliation",admin.id,{...out});
    return json(out);
  }catch(error){
    console.error("Manual invoice reconciliation failed",error);
    return json({error:"Unable to reconcile invoices. Retry or check your access."},400);
  }
}