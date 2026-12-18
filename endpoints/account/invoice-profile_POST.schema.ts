import { z } from "zod";
import { GST_STATE_CODES, INDIAN_STATES } from "../../helpers/indianLocationsData";
import superjson from "superjson";

export const schema=z.object({
  legalName:z.string().trim().min(2,"Enter your full legal name.").max(200),
  lineOne:z.string().trim().min(5,"Enter your building and street.").max(300),
  lineTwo:z.string().trim().max(200),
  city:z.string().trim().min(2,"Enter your city or district.").max(100),
  state:z.enum(INDIAN_STATES,{errorMap:()=>({message:"Select your state."})}),
  pinCode:z.string().trim().regex(/^[1-9]\d{5}$/,"Enter a valid six-digit PIN code."),
  registration:z.enum(["registered","unregistered"],{errorMap:()=>({message:"Select your GST registration status."})}),
  gstin:z.string().trim().toUpperCase(),
  confirmed:z.literal(true,{errorMap:()=>({message:"Confirm your billing details."})})
}).strict().superRefine((v,ctx)=>{
  if(v.registration==="registered"
    ? !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[A-Z0-9]$/.test(v.gstin) || v.gstin.slice(0,2)!==String(GST_STATE_CODES[v.state]).padStart(2,"0")
    : !!v.gstin) ctx.addIssue({code:"custom",path:["gstin"],message:"Enter a valid GSTIN for the selected state and registration status."});
});
export type InputType=z.infer<typeof schema>;
export type OutputType={success:true};
export function profileAddress(v:InputType){
  return [v.lineOne,v.lineTwo,v.city+", "+v.state+" - "+v.pinCode,"INDIA"].filter(Boolean).join("\n");
}
export async function saveInvoiceProfile(data:InputType){
  const response=await fetch("/_api/account/invoice-profile",{method:"POST",headers:{"Content-Type":"application/json"},body:superjson.stringify(schema.parse(data))});
  const result=superjson.parse<{error?:string}>(await response.text());
  if(!response.ok) throw new Error(result.error||"Could not save billing details.");
}