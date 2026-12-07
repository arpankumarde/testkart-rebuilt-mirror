import { z } from "zod";
import superjson from "superjson";
import type { AffiliateProduct } from "../../../helpers/affiliateCatalogue";
export const schema=z.object({q:z.string().trim().max(100).default(""),kind:z.enum(["all","course","notes","test","bundle","live-course"]).default("all"),page:z.coerce.number().int().min(1).max(1000).default(1)});
export type InputType=z.input<typeof schema>;
export type AffiliateLinkRow={code:string;title:string;kind:string;url:string;clicks:number;orders:number;estimatedReward:number};
export type OutputType={products:AffiliateProduct[];hasMore:boolean;links:AffiliateLinkRow[];totals:{clicks:number;orders:number;estimatedReward:number;activeLinks:number}};
export async function getStudentAffiliateDashboard(input:InputType):Promise<OutputType>{
 const v=schema.parse(input);
 const res=await fetch("/_api/student/affiliate/dashboard?"+new URLSearchParams({q:v.q,kind:v.kind,page:String(v.page)}));
 const result=superjson.parse<OutputType & {error?:string}>(await res.text());
 if(!res.ok)throw new Error(result.error||"Could not load affiliate dashboard");
 return result;
}