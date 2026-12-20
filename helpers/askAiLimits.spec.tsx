import { askAiLimitsSchema, decodeAskAiLimits, DEFAULT_ASK_AI_LIMITS, MAX_ASK_AI_MODEL_LIMIT } from "./askAiLimits";
describe("Ask AI limit settings",()=>{
  it("preserves the existing defaults until settings are saved",()=>{
    expect(decodeAskAiLimits(undefined)).toEqual({userDailyLimit:12,dailyModelLimit:300});
  });
  it("reads persisted numbers, including zero to pause each feature",()=>{
    expect(decodeAskAiLimits('{"userDailyLimit":0,"dailyModelLimit":600}')).toEqual({userDailyLimit:0,dailyModelLimit:600});
    expect(decodeAskAiLimits('{"userDailyLimit":50,"dailyModelLimit":0}')).toEqual({userDailyLimit:50,dailyModelLimit:0});
  });
  it("rejects negatives, non-integers, oversized or malformed values",()=>{
    expect(askAiLimitsSchema.safeParse({userDailyLimit:-1,dailyModelLimit:1}).success).toBe(false);
    expect(askAiLimitsSchema.safeParse({userDailyLimit:1.5,dailyModelLimit:1}).success).toBe(false);
    expect(askAiLimitsSchema.safeParse({userDailyLimit:1,dailyModelLimit:MAX_ASK_AI_MODEL_LIMIT+1}).success).toBe(false);
    expect(decodeAskAiLimits("invalid")).toEqual(DEFAULT_ASK_AI_LIMITS);
  });
});