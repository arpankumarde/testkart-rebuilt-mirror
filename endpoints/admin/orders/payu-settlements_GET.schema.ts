import { z } from "zod";
import { isCalendarDate, shiftCalendarDate, istCalendarDate } from "../../../helpers/istReporting";
export const schema=z.object({
  from:z.string().refine(isCalendarDate), to:z.string().refine(isCalendarDate),
  page:z.coerce.number().int().min(1).max(1)
}).refine(v=>v.from<=v.to && v.to<=istCalendarDate() && v.to<=shiftCalendarDate(v.from,30));

export type Entry={extraFee:number;extraTax:number;id:string;ref:string;action:string;status:string;date:string;amount:number;net:number|null;fees:number;tax:number;cgst:number;sgst:number;igst:number};
export type Settlement={derived:boolean;id:string;utr:string;date:string;gross:number;net:number;fee:number;extraFee:number;tax:number;extraTax:number;refund:number;chargeback:number;adjustment:number;refundReversal:number;chargebackReversal:number;entries:Entry[]};
export type OutputType={rows:Settlement[];complete:boolean;synced:string|null;more:boolean;test:boolean};
export async function fetchSettlementPage(from:string,to:string,page:number,signal?:AbortSignal):Promise<OutputType>{
  const search=new URLSearchParams({from,to,page:String(page)});
  const res=await fetch("/_api/admin/orders/payu-settlements?"+search,{credentials:"same-origin",cache:"no-store",signal});
  const value=await res.json();
  if(!res.ok) throw new Error(value.error||"Could not load PayU settlements.");
  return value;
}