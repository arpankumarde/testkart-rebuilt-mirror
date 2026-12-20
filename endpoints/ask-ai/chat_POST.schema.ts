import { z } from "zod";
export const schema = z.object({
  question: z.string().trim().min(2).max(500),
  previousTopic: z.string().trim().max(120).optional(),
  previousEducator: z.string().trim().max(120).optional(),
});
export type InputType = z.infer<typeof schema>;
export type AskAiProduct = { id: string; title: string; kind: "test"|"course"|"bundle"|"product"; href: string; teacher: string; priceLabel: string; thumbnailUrl: string | null };
export type AskAiSource = { title: string; href: string; excerpt?: string };
export type OutputType = { answer: string; products: AskAiProduct[]; sources: AskAiSource[]; topic?: string; educator?: string|null; moreHref?: string; moreLabel?: string; remaining: number };
export class AskAiRequestError extends Error {
  constructor(message:string,public readonly status:number){super(message);this.name="AskAiRequestError";}
}
export async function postAskAi(input: InputType, signal?: AbortSignal): Promise<OutputType> {
  const response = await fetch("/_api/ask-ai/chat", {method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(schema.parse(input)),signal});
  const result = await response.json();
  if (!response.ok) throw new AskAiRequestError(result.error || "Ask AI is temporarily unavailable.", response.status);
  return result as OutputType;
}