import { askAiLimitsSchema, type AskAiLimits } from "../../../helpers/askAiLimits";
export const schema=askAiLimitsSchema;
export type InputType=AskAiLimits;
export type OutputType=AskAiLimits;
export async function postAskAiLimits(input:InputType):Promise<OutputType>{
  const r=await fetch("/_api/admin/ai-usage/ask-ai-limits",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(schema.parse(input))});
  const result=await r.json();
  if(!r.ok)throw new Error(result.error||"Couldn't save Ask AI limits.");
  return result;
}