import { db } from "./db";
import { ASK_AI_LIMITS_KEY, decodeAskAiLimits, type AskAiLimits } from "./askAiLimits";
// Read persisted settings once per new request. No in-memory cache, so changes
// take effect for subsequent requests on every serverless instance.
export async function getAskAiLimits(): Promise<AskAiLimits> {
  const row = await db.selectFrom("platformSettings").select("settingValue")
    .where("settingKey", "=", ASK_AI_LIMITS_KEY).executeTakeFirst();
  return decodeAskAiLimits(row?.settingValue);
}