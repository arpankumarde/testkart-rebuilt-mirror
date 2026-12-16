import type { ClaudeModel } from "./aiModels";

/**
 * One text answer from Claude (Anthropic Messages API). Uses fetch and not the
 * Anthropic SDK: the SDK imports Node modules such as child_process and fs, and
 * imports like that have stalled backend deploys on this project. Server-only.
 */

const CLAUDE_URL = "https://api.anthropic.com/v1/messages";
const CLAUDE_API_VERSION = "2026-10-21";

/** Claude's thinking counts towards max_tokens, so callers' limits for the visible answer get this on top. */
const THINKING_HEADROOM = 8000;
const DEFAULT_ANSWER_TOKENS = 8000;

const JSON_ONLY = "Reply with a single valid JSON object only: no markdown fence and no text before or after it.";

/** Read through a cast because the env type only lists keys that are already connected. */
export const getClaudeApiKey = (): string | undefined =>
  (process.env as Record<string, string | undefined>).ANTHROPIC_API_KEY || undefined;

export type ClaudeFailure = "no_balance" | "key_rejected" | "not_configured" | "refused" | "outage";

export class ClaudeTextError extends Error {
  constructor(
    public reason: ClaudeFailure,
    message: string
  ) {
    super(message);
    this.name = "ClaudeTextError";
  }
}

export type ClaudeTextRequest = {
  model: ClaudeModel;
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  /** Tokens for the visible answer. */
  maxTokens?: number;
  json?: boolean;
  /** How much Claude thinks first: low for short copy, medium where a wrong answer matters. */
  effort?: "low" | "medium";
  timeoutMs?: number;
};

function failureFor(status: number, body: string): ClaudeFailure {
  let error: { type?: string; message?: string; details?: { error_code?: string } } = {};
  try {
    error = (JSON.parse(body) as { error?: typeof error }).error ?? {};
  } catch {
    // A gateway can answer with HTML; the status alone decides then.
  }
  if (
    status === 402 ||
    error.type === "billing_error" ||
    error.details?.error_code === "enforced_spend_limit_reached" ||
    /credit balance is too low/i.test(error.message ?? "")
  ) {
    return "no_balance";
  }
  if (status === 401 || status === 403) return "key_rejected";
  return "outage";
}

const stripFence = (text: string) =>
  text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

export async function claudeText(request: ClaudeTextRequest): Promise<string> {
  const apiKey = getClaudeApiKey();
  if (!apiKey) throw new ClaudeTextError("not_configured", "ANTHROPIC_API_KEY is not set");

  const system = [
    ...request.messages.filter((m) => m.role === "system").map((m) => m.content),
    ...(request.json ? [JSON_ONLY] : []),
  ].join("\n\n");

  let status: number;
  let body: string;
  try {
    const response = await fetch(CLAUDE_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": CLAUDE_API_VERSION,
      },
      body: JSON.stringify({
        model: request.model,
        max_tokens: (request.maxTokens ?? DEFAULT_ANSWER_TOKENS) + THINKING_HEADROOM,
        ...(system ? { system } : {}),
        messages: request.messages.filter((m) => m.role !== "system"),
        output_config: { effort: request.effort ?? "low" },
      }),
      signal: AbortSignal.timeout(request.timeoutMs ?? 60000),
    });
    status = response.status;
    body = await response.text();
  } catch (error) {
    throw new ClaudeTextError("outage", error instanceof Error ? error.message : String(error));
  }

  if (status < 200 || status >= 300) {
    throw new ClaudeTextError(failureFor(status, body), `${status} ${body.slice(0, 200)}`);
  }

  let message: { stop_reason?: string; content?: { type?: string; text?: string }[] };
  try {
    message = JSON.parse(body);
  } catch {
    throw new ClaudeTextError("outage", "Claude sent an unreadable reply");
  }
  if (message.stop_reason === "refusal") throw new ClaudeTextError("refused", "Claude declined the request");

  const text = (message.content ?? [])
    .filter((block) => block.type === "text")
    .map((block) => block.text ?? "")
    .join("")
    .trim();
  if (!text) throw new ClaudeTextError("outage", `empty reply (${message.stop_reason ?? "no stop reason"})`);
  return request.json ? stripFence(text) : text;
}