import { z } from "zod";
import superjson from "superjson";

const id=z.number().int().positive().max(2147483647);
const cursor=z.object({ordersBefore:id.nullable(),subscriptionsBefore:id.nullable()}).strict();
export const schema=z.discriminatedUnion("mode",[
  z.object({mode:z.literal("recent"),cursor:cursor.optional()}).strict(),
  z.object({mode:z.literal("order"),id}).strict(),
  z.object({mode:z.literal("subscription"),id}).strict(),
]);
export type InputType=z.infer<typeof schema>;
export type Cursor=z.infer<typeof cursor>;
export type OutputType={
  ordersChecked:number; subscriptionsChecked:number;
  commissionIssued:number; creatorIssued:number; subscriptionsIssued:number;
  noNewDocuments:number; failures:{kind:"order"|"subscription";id:number}[];
  next:Cursor|null;
  remaining?:number;
  batchesLeft?:number;
};
export async function getInvoiceQueue(){
  const response=await fetch("/_api/admin/finance/invoices?view=queue",{credentials:"same-origin"});
  if(!response.ok)throw new Error("Could not load invoice counts.");
  return superjson.parse<{commission:number;customer:number;subscription:number;historical:number;blocked:number;orders:number;subscriptions:number}>(await response.text());
}
export async function postReconcileInvoices(input:InputType):Promise<OutputType>{
  const response=await fetch("/_api/admin/finance/reconcile-invoices",{
    method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},
    body:superjson.stringify(schema.parse(input))
  });
  const data=superjson.parse<OutputType & {error?:string}>(await response.text());
  if(!response.ok)throw new Error(data.error||"Unable to reconcile invoices");
  return data;
}