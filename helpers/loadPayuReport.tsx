import {fetchSettlementPage} from "../endpoints/admin/orders/payu-settlements_GET.schema";
export function loadPayuReport(from:string,to:string,signal:AbortSignal){
  return fetchSettlementPage(from,to,1,signal);
}