import { z } from "zod";
export const schema=z.object({});
export type OutputType={remaining:number;userDailyLimit:number};
export async function getAskAiQuota(signal?:AbortSignal):Promise<OutputType>{
  const response=await fetch("/_api/ask-ai/quota",{credentials:"same-origin",signal,cache:"no-store"});
  if(!response.ok)throw new Error("Couldn't check Ask AI limit.");
  return response.json();
}