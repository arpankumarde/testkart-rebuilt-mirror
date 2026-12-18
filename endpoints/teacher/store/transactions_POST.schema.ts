import {z} from "zod";
export const sources=["TeachApp","Testkart"] as const;
export const statuses=["Failed","Pending","Success","Free","Cancelled","Refunded"] as const;
export const schema=z.object({
  source:z.enum(["All",...sources]),
  status:z.enum(["All",...statuses]),
  search:z.string().trim().max(80),
  page:z.number().int().min(1).max(100000)
}).strict();
export type InputType=z.infer<typeof schema>;
export const pageSize=20;
export type Transaction={id:number;placed:string;source:typeof sources[number];outcome:typeof statuses[number];product:string;student:string;phone:string|null;amount:number};
export type OutputType={rows:Transaction[];total:number;contacts:boolean};
export async function getStoreTransactions(input:InputType,signal?:AbortSignal):Promise<OutputType>{
  const response=await fetch("/_api/teacher/store/transactions",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(input),signal});
  if(!response.ok)throw Error(response.status===403?"Transactions require a live website and owner access.":"Unable to load transactions.");
  return response.json();
}