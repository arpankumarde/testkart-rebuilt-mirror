import superjson from "superjson";
import { z } from "zod";
import { spotlightConfigSchema } from "../../../helpers/homepageExamSpotlight";
export const schema=spotlightConfigSchema;
export type InputType=z.infer<typeof schema>;
export type OutputType={success:true};
export async function saveAdminExamSpotlights(input:InputType):Promise<OutputType>{
 const res=await fetch("/_api/admin/exam-spotlights/config",{method:"POST",headers:{"Content-Type":"application/json"},body:superjson.stringify(schema.parse(input))});
 const result=superjson.parse<OutputType & {error?:string}>(await res.text());
 if(!res.ok)throw new Error(result.error||"Unable to save spotlights");
 return result;
}