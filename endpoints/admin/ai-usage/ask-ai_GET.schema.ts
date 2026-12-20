import { z } from "zod";
export const schema=z.object({});
export type OutputType={requests:number;activeUsers:number;modelAttempts:number;dailyModelLimit:number;userDailyLimit:number;requests7d:number;modelAttempts7d:number};
export async function getAskAiUsage(signal?:AbortSignal):Promise<OutputType>{
  const r=await fetch("/_api/admin/ai-usage/ask-ai",{signal,credentials:"same-origin"});
  if(!r.ok)throw new Error("Couldn't load Ask AI usage.");
  return r.json();
}