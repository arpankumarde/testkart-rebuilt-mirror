/**
 * The AI providers an admin can pick, and which Claude model does which job.
 * Shared by the server and the admin pages, so it holds no keys and no calls.
 */

export const AI_PROVIDERS = ["deepseek", "claude"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];
export const DEFAULT_AI_PROVIDER: AiProvider = "deepseek";

/** The revenue autopilot can also run on Floot AI. */
export const AUTOPILOT_AI_PROVIDERS = ["deepseek", "claude", "floot"] as const;
export type AutopilotAiProvider = (typeof AUTOPILOT_AI_PROVIDERS)[number];

export const AI_PROVIDER_LABELS: Record<AutopilotAiProvider, string> = {
  deepseek: "DeepSeek",
  claude: "Claude",
  floot: "Floot AI",
};

/**
 * small: titles, descriptions, listing fields, bullet points, autopilot messages.
 * main: anything where a wrong answer matters, such as questions, options and exam pages.
 * Sonnet and Haiku only, by the owner's rule: do not add Opus.
 */
export const CLAUDE_TASK_MODELS = { small: "claude-haiku-5-5", main: "claude-sonnet-5-6" } as const;
export type ClaudeTask = keyof typeof CLAUDE_TASK_MODELS;
export type ClaudeModel = (typeof CLAUDE_TASK_MODELS)[ClaudeTask];

export const CLAUDE_TASK_TEXT: Record<ClaudeTask, { label: string; jobs: string }> = {
  main: { label: "Claude Sonnet 5.6", jobs: "Questions, answer options, explanations, quizzes and exam pages" },
  small: { label: "Claude Haiku 5.5", jobs: "Titles, descriptions, listing details, bullet points and autopilot messages" },
};

export const isAiProvider = (value: unknown): value is AiProvider =>
  AI_PROVIDERS.includes(value as AiProvider);