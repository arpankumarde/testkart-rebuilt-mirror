import type {Settlement,Entry} from "../endpoints/admin/orders/payu-settlements_GET.schema";
type Row=Record<string,unknown>;
const str=(value:unknown)=>String(value??"").trim();
function money(value:unknown,required=false){
  const raw=str(value);
  if(!raw&&!required)return 0;
  if(!/^-?\d+(\.\d+)?$/.test(raw))throw Error("Unexpected PayU amount");
  return Number(raw);
}
function entry(t:Row):Entry{
  if(t.settlementCurrency && t.settlementCurrency!=="INR") throw Error("Unsupported currency");
  return {
    id:str(t.payuId),ref:str(t.merchantTransactionId),date:str(t.transactionDate),action:str(t.action),status:str(t.paymentStatus),
    amount:money(t.transactionAmount,true),extraFee:money(t.additionalTdrFee),extraTax:money(t.additionalTdrTax),net:str(t.merchantNetAmount)?money(t.merchantNetAmount):null,
    fees:str(t.totalProcessingFee)?money(t.totalProcessingFee):money(t.merchantServiceFee)+money(t.additionalTdrFee),
    tax:str(t.totalServiceTax)?money(t.totalServiceTax):(str(t.merchantServiceTax)?money(t.merchantServiceTax):money(t.cgst)+money(t.sgst)+money(t.igst))+money(t.additionalTdrTax),
    cgst:money(t.cgst),sgst:money(t.sgst),igst:money(t.igst)
  };
}
export function normalizeSettlement(r:Row):Settlement{
  if(!str(r.settlementId)||!str(r.settlementCompletedDate))throw Error("Missing settlement identity");
  const entries=r.transaction??r.transactions??[];
  if(!Array.isArray(entries))throw Error("Unexpected PayU transaction list");
  return {id:str(r.settlementId),utr:str(r.utrNumber),date:str(r.settlementCompletedDate),
    derived:!str(r.transactionAmount),gross:money(r.transactionAmount),net:money(r.settlementAmount,true),
    fee:money(r.serviceFee),extraFee:money(r.additionalServiceFee),tax:money(r.serviceTax),extraTax:money(r.additionalServiceTax),
    refund:money(r.refundAmount),chargeback:money(r.chargebackAmount),adjustment:money(r.adjustmentAmount),
    refundReversal:money(r.refundReversalAmount),chargebackReversal:money(r.chargebackReversalAmount),
    entries:entries.map(entry)};
}
// A UTR can span several API pages. Its totals belong to the whole transfer.
export function combineSettlements(rows:Settlement[]){
  const map=new Map<string,Settlement>();
  for(const r of rows){
    const key=JSON.stringify([r.id,r.utr]);
    const previous=map.get(key);
    if(previous)previous.entries.push(...r.entries);
    else map.set(key,{...r,entries:[...r.entries]});
  }
  for(const r of map.values()){
    if(!r.derived)continue;
    if(!r.entries.length)throw Error("Missing settlement breakdown");
    r.fee=r.tax=r.extraFee=r.extraTax=r.refund=r.adjustment=r.chargeback=r.refundReversal=r.chargebackReversal=0;
    for(const t of r.entries){
      const action=t.action.toLowerCase().replace(/[^a-z]/g,"");
      const amount=Math.abs(t.amount);
      if(action==="capture"||action==="sale") r.gross+=t.amount;
      else if(action.includes("refund")&&action.includes("revers"))r.refundReversal+=amount;
      else if(action.includes("chargeback")&&action.includes("revers"))r.chargebackReversal+=amount;
      else if(action.includes("refund"))r.refund+=amount;
      else if(action==="chargeback")r.chargeback+=amount;
      else if(action.includes("debit"))r.adjustment-=amount;
      else if(action.includes("credit"))r.adjustment+=amount;
      r.extraFee+=t.extraFee;r.fee+=t.fees-t.extraFee;
      r.extraTax+=t.extraTax;r.tax+=t.tax-t.extraTax;
    }
  }
  return [...map.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
export function difference(r:Settlement){
  return Math.round((r.net-(r.gross-r.fee-r.extraFee-r.tax-r.extraTax-r.refund-r.chargeback+r.adjustment+r.refundReversal+r.chargebackReversal))*100)/100;
}