import { db } from "./db";
import { DEFAULT_AI_PROVIDER, isAiProvider, type AiProvider } from "./aiModels";

export const AI_PROVIDER_KEY = "ai_provider";

export type AiProviderSettings = { aiProvider: AiProvider };

/** Which provider answers the teacher and admin AI tools. Server-only. */
export async function getAiProviderSettings(): Promise<AiProviderSettings> {
  const row = await db
    .selectFrom("platformSettings")
    .select("settingValue")
    .where("settingKey", "=", AI_PROVIDER_KEY)
    .executeTakeFirst();
  return { aiProvider: isAiProvider(row?.settingValue) ? row.settingValue : DEFAULT_AI_PROVIDER };
}