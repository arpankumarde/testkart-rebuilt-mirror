import { z } from "zod";
export const schema=z.object({keys:z.array(z.string().min(3).max(240)).min(1).max(80)});
export type OutputType=Record<string,string>;
export async function getBadges(keys:string[]):Promise<OutputType>{
 const res=await fetch("/_api/teachers/badges",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({keys})});
 if(!res.ok)throw new Error("Could not load educator badges");
 return res.json();
}