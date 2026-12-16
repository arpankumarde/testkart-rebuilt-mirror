import { sql } from "kysely";
import { flootAi } from "@floot/ai";
import { db } from "./db";
import { postToGoogleChat } from "./postToGoogleChat";
import { claudeText, ClaudeTextError } from "./claudeText";
import { getAiProviderSettings, type AiProviderSettings } from "./getAiProviderSettings";
import { AI_PROVIDER_LABELS, CLAUDE_TASK_MODELS, DEFAULT_AI_PROVIDER, type AiProvider, type ClaudeTask } from "./aiModels";

/**
 * The one door to chat AI for teacher and admin features. An admin picks the
 * provider in Settings, AI provider (helpers/getAiProviderSettings). When it
 * fails (balance used up, key rejected, outage, network error) the same request
 * goes to the next one and the ops Google Chat space is alerted, at most once
 * an hour per provider and reason:
 *   Claude chosen:   Claude, then DeepSeek, then Floot AI
 *   DeepSeek chosen: DeepSeek, then Floot AI
 *
 * Returns a Response shaped like DeepSeek's chat completion, so callers keep
 * reading `choices[0].message.content`. When every provider fails it returns a
 * 503 whose body names no provider. Claude ignores `temperature`, which its API
 * no longer takes. Server-only.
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

type FailureReason = "no_balance" | "key_rejected" | "not_configured" | "refused" | "outage";

const REASON_TEXT: Record<FailureReason, string> = {
  no_balance: "balance has run out",
  key_rejected: "rejected the API key",
  not_configured: "API key is not set",
  refused: "declined a request",
  outage: "is failing or unreachable",
};

const TOP_UP_URL: Record<AiProvider, string> = {
  deepseek: "https://platform.deepseek.com/top_up",
  claude: "https://platform.claude.com/settings/billing",
};

class ProviderError extends Error {
  constructor(
    public reason: FailureReason,
    message: string
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

function reasonForStatus(status: number): FailureReason {
  if (status === 402) return "no_balance";
  if (status === 401 || status === 403) return "key_rejected";
  return "outage";
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function alertOnce(provider: AiProvider, next: string, reason: FailureReason, detail: string, feature: string): Promise<void> {
  try {
    const claimed = await sql<{ id: number }>`
      INSERT INTO platform_settings (setting_key, setting_value, updated_at)
      VALUES (${`ai_fallback_alert_${provider}_${reason}`}, ${new Date().toISOString()}, now())
      ON CONFLICT (setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = now()
      WHERE platform_settings.updated_at < now() - interval '1 hour'
      RETURNING id
    `.execute(db);
    if (claimed.rows.length === 0) return;
    await postToGoogleChat(
      [
        `*AI fallback on: ${AI_PROVIDER_LABELS[provider]} ${REASON_TEXT[reason]}*`,
        `Teacher and admin AI tools are now answered by ${next} until ${AI_PROVIDER_LABELS[provider]} works again.`,
        `First failing feature: ${feature}. Detail: ${detail.slice(0, 200)}`,
        reason === "no_balance" ? `Top up at ${TOP_UP_URL[provider]}` : "",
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

async function viaDeepSeek(request: AiChatRequest): Promise<Response> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new ProviderError("not_configured", "no key");
  const response = await fetch(DEEPSEEK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: DEEPSEEK_MODEL, stream: false, ...request }),
  });
  if (response.ok) return response;
  throw new ProviderError(reasonForStatus(response.status), `${response.status} ${(await response.text()).slice(0, 200)}`);
}

async function readSettings(): Promise<AiProviderSettings> {
  try {
    return await getAiProviderSettings();
  } catch (error) {
    console.error("[aiChatCompletion] could not read the AI provider setting:", error);
    return { aiProvider: DEFAULT_AI_PROVIDER };
  }
}

export async function aiChatCompletion(
  request: AiChatRequest,
  /**
   * Both are Claude's only. claudeTask: small runs on Haiku, main (default) on Sonnet.
   * effort: medium where a wrong answer matters, such as question keys.
   */
  options: { feature: string; claudeTask?: ClaudeTask; effort?: "low" | "medium" }
): Promise<Response> {
  const { aiProvider } = await readSettings();
  const providers: AiProvider[] = aiProvider === "claude" ? ["claude", "deepseek"] : ["deepseek"];

  for (const [index, provider] of providers.entries()) {
    try {
      if (provider === "deepseek") return await viaDeepSeek(request);
      const content = await claudeText({
        model: CLAUDE_TASK_MODELS[options.claudeTask ?? "main"],
        messages: request.messages,
        maxTokens: request.max_tokens,
        json: request.response_format?.type === "json_object",
        effort: options.effort,
      });
      return jsonResponse({ choices: [{ message: { role: "assistant", content } }], provider });
    } catch (error) {
      const reason: FailureReason = error instanceof ProviderError || error instanceof ClaudeTextError ? error.reason : "outage";
      const detail = error instanceof Error ? error.message : String(error);
      const next = providers[index + 1] ? AI_PROVIDER_LABELS[providers[index + 1]] : `Floot AI (${FALLBACK_MODEL}, billed to Floot credits)`;
      console.error(`[aiChatCompletion] ${provider} failed for ${options.feature} (${reason}): ${detail}; using ${next}`);
      // A declined request says nothing about the provider's health.
      if (reason !== "refused") await alertOnce(provider, next, reason, detail, options.feature);
    }
  }

  try {
    const content = await viaFloot(request);
    if (!content) throw new Error("empty reply");
    return jsonResponse({ choices: [{ message: { role: "assistant", content } }], provider: "fallback" });
  } catch (error) {
    console.error(`[aiChatCompletion] Floot AI fallback failed for ${options.feature}:`, error);
    return jsonResponse({ error: "The AI service is unavailable right now." }, 503);
  }
}