import { z } from "zod";
import { ASK_AI_LIMIT, ASK_AI_GLOBAL_LIMIT } from "./askAiQuery";
export const ASK_AI_LIMITS_KEY = "ask_ai_limits";
export const MAX_ASK_AI_USER_LIMIT = 1000;
export const MAX_ASK_AI_MODEL_LIMIT = 100000;
export const askAiLimitsSchema = z.object({
  userDailyLimit: z.number().int().min(0).max(MAX_ASK_AI_USER_LIMIT),
  dailyModelLimit: z.number().int().min(0).max(MAX_ASK_AI_MODEL_LIMIT),
}).strict();
export type AskAiLimits = z.infer<typeof askAiLimitsSchema>;
export const DEFAULT_ASK_AI_LIMITS: AskAiLimits = { userDailyLimit: ASK_AI_LIMIT, dailyModelLimit: ASK_AI_GLOBAL_LIMIT };
export function decodeAskAiLimits(value: string | null | undefined): AskAiLimits {
  if (!value) return {...DEFAULT_ASK_AI_LIMITS};
  try {
    const parsed = askAiLimitsSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : {...DEFAULT_ASK_AI_LIMITS};
  } catch { return {...DEFAULT_ASK_AI_LIMITS}; }
}