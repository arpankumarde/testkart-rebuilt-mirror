import {z} from "zod";
export const schema=z.object({});
export type InputType=z.infer<typeof schema>;
export type Month={month:string;products:number;subscriptions:number;sponsorship:number;purchases:number;refunds:number;mrr:number;paid:number;renewing:number;missing:number;introductory:number;expiring:number};
export type OutputType=Month[];
export async function getFinanceTrends():Promise<OutputType>{
 const r=await fetch("/_api/admin/finance/trends",{cache:"no-store"});
 if(!r.ok)throw Error("Could not load finance trends");
 return r.json();
}