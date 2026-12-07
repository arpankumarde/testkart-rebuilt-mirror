import { z } from "zod";
import superjson from "superjson";
export const schema=z.object({kind:z.enum(["course","notes","test","bundle","live-course"]),id:z.string().min(1).max(64)});
export type InputType=z.input<typeof schema>;
export type OutputType={code:string;url:string};
export async function postStudentAffiliateLink(input:InputType):Promise<OutputType>{
 const result=await fetch("/_api/student/affiliate/link",{method:"POST",headers:{"Content-Type":"application/json"},body:superjson.stringify(schema.parse(input))});
 const parsed=superjson.parse<OutputType & {error?:string}>(await result.text());
 if(!result.ok) throw new Error(parsed.error||"Could not generate link");
 return parsed;
}