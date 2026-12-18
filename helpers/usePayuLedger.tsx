import {useQuery,useQueryClient} from "@tanstack/react-query";
export function usePayuLedger(){
  const client=useQueryClient();
  return useQuery({queryKey:["admin","payu-sync"],staleTime:5*60_000,refetchOnWindowFocus:true,retry:false,
    queryFn:async()=>{
      const res=await fetch("/_api/admin/finance/payu-sync",{method:"POST",headers:{"x-payu-sync":"1","Content-Type":"application/json"},body:"{}"});
      if(!res.ok)throw Error("PayU update delayed");
      const {updated}=await res.json();
      if(updated)await Promise.all(["payu-totals","payu-settlements"].map(k=>client.invalidateQueries({queryKey:["admin",k]})));
      return true;
    }});
}
export function syncLabel(value:string|null){
 return value?"Last checked "+new Date(value).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"})+" IST":"Awaiting first import";
}