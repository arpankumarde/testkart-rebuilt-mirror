import { z } from "zod";
import superjson from "superjson";
export const schema=z.object({range:z.enum(["7d","30d","90d","all"]).default("30d"),role:z.enum(["all","student","teacher"]).default("all")});
export type InputType=z.input<typeof schema>;
export type Summary={newLinks:number;participants:number;clicks:number;orders:number;pending:number;credited:number;reversed:number;platformShare:number;remainingShare:number};
export type AffiliateRow={studentId:number;ownerRole:"student"|"teacher";displayName:string|null;links:number;clicks:number;orders:number;pending:number;credited:number};
export type ProductRow={kind:string;productId:string;title:string;links:number;clicks:number;orders:number;rewards:number};
export type RewardRow={orderId:number;studentId:number;ownerRole:"student"|"teacher";displayName:string|null;title:string;paidAt:string;amount:number;status:string};
export type OutputType={summary:Summary;affiliates:AffiliateRow[];products:ProductRow[];recent:RewardRow[]};
export async function getAdminAffiliateDashboard(input:InputType):Promise<OutputType>{
 const {range,role}=schema.parse(input);
 const res=await fetch("/_api/admin/affiliates/dashboard?range="+encodeURIComponent(range)+"&role="+encodeURIComponent(role),{cache:"no-store"});
 const data=superjson.parse<OutputType & {error?:string}>(await res.text());
 if(!res.ok) throw new Error(data.error||"Could not load affiliate reporting");
 return data;
}