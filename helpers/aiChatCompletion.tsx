import { sql } from "kysely";
import { flootAi } from "@floot/ai";
import { db } from "./db";
import { postToGoogleChat } from "./postToGoogleChat";

/**
 * The one door to chat AI for teacher and admin features. Calls DeepSeek and,
 * when DeepSeek fails (balance used up, key rejected, outage, network error),
 * answers the same request with Floot AI instead and alerts the ops Google
 * Chat space (at most once an hour per reason).
 *
 * Returns a Response shaped like DeepSeek's chat completion, so callers keep
 * reading `choices[0].message.content`. When both providers fail it returns a
 * 503 whose body names no provider. Server-only.
 */

export type AiChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type AiChatRequest = {
  messages: AiChatMessage[];
  max_tokens?: number;
  temperature?: number;
  response_format?: { type: "json_object" | "text" };
};

const DEEPSEEK_URL = "https://api.deepseek.com/chat/completions";
const DEEPSEEK_MODEL = "deepseek-chat";
const FALLBACK_MODEL = "gpt-6-luna";

type FailureReason = "no_balance" | "key_rejected" | "not_configured" | "outage";

const REASON_TEXT: Record<FailureReason, string> = {
  no_balance: "DeepSeek balance has run out (402)",
  key_rejected: "DeepSeek rejected the API key",
  not_configured: "DEEPSEEK_API_KEY is not set",
  outage: "DeepSeek is failing or unreachable",
};

function reasonForStatus(status: number): FailureReason {
  if (status === 402) return "no_balance";
  if (status === 401 || status === 403) return "key_rejected";
  return "outage";
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function alertOnce(reason: FailureReason, detail: string, feature: string): Promise<void> {
  try {
    const claimed = await sql<{ id: number }>`
      INSERT INTO platform_settings (setting_key, setting_value, updated_at)
      VALUES (${`ai_fallback_alert_${reason}`}, ${new Date().toISOString()}, now())
      ON CONFLICT (setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = now()
      WHERE platform_settings.updated_at < now() - interval '1 hour'
      RETURNING id
    `.execute(db);
    if (claimed.rows.length === 0) return;
    await postToGoogleChat(
      [
        `*AI fallback on: ${REASON_TEXT[reason]}*`,
        `Teacher and admin AI tools are now answered by Floot AI (${FALLBACK_MODEL}, billed to Floot credits) until DeepSeek works again.`,
        `First failing feature: ${feature}. Detail: ${detail.slice(0, 200)}`,
        reason === "no_balance" ? "Top up at https://platform.deepseek.com/top_up" : "",
      ]
        .filter(Boolean)
        .join("\n")
    );
  } catch (error) {
    console.error("[aiChatCompletion] alert failed:", error);
  }
}

async function viaFloot(request: AiChatRequest): Promise<string> {
  const instructions = request.messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const wantsJson = request.response_format?.type === "json_object";
  const turns = request.messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ type: "message", role: m.role, content: m.content }));
  // JSON mode needs the word "json" inside the input messages, not only in the instructions.
  const result = (await flootAi.chat({
    model: FALLBACK_MODEL,
    instructions: wantsJson ? undefined : instructions || undefined,
    input: wantsJson
      ? [{ type: "message", role: "developer", content: `${instructions}\n\nReply with a single valid JSON object only.`.trim() }, ...turns]
      : turns,
    max_output_tokens: request.max_tokens,
    reasoning: { effort: "none" },
    ...(wantsJson ? { text: { format: { type: "json_object" } } } : {}),
  } as Parameters<typeof flootAi.chat>[0])) as unknown as {
    output?: { type?: string; content?: { type?: string; text?: string }[] }[];
  };
  return (result.output ?? [])
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content ?? [])
    .filter((part) => part.type === "output_text")
    .map((part) => part.text ?? "")
    .join("\n")
    .trim();
}

export async function aiChatCompletion(request: AiChatRequest, options: { feature: string }): Promise<Response> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  let reason: FailureReason = "not_configured";
  let detail = "no key";

  if (apiKey) {
    try {
      const response = await fetch(DEEPSEEK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: DEEPSEEK_MODEL, stream: false, ...request }),
      });
      if (response.ok) return response;
      reason = reasonForStatus(response.status);
      detail = `${response.status} ${(await response.text()).slice(0, 200)}`;
    } catch (error) {
      reason = "outage";
      detail = error instanceof Error ? error.message : String(error);
    }
  }

  console.error(`[aiChatCompletion] DeepSeek failed for ${options.feature} (${reason}): ${detail}; using Floot AI`);
  await alertOnce(reason, detail, options.feature);

  try {
    const content = await viaFloot(request);
    if (!content) throw new Error("empty reply");
    return jsonResponse({ choices: [{ message: { role: "assistant", content } }], provider: "fallback" });
  } catch (error) {
    console.error(`[aiChatCompletion] Floot AI fallback failed for ${options.feature}:`, error);
    return jsonResponse({ error: "The AI service is unavailable right now." }, 503);
  }
}