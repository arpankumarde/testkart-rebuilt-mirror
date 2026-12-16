import { SITE_ORIGIN } from "./shareLinks";

/**
 * Client-safe facts about the two MCP connectors, for the "Use Testkart from your AI assistant"
 * cards on the admin and teacher dashboards. The server side lives in helpers/mcpOauth, which
 * imports the database and so cannot be bundled into a page.
 */

export type AiConnectorAudience = "admin" | "teacher";

/** One app the viewer has connected, newest use first. */
export type AiConnection = {
  clientName: string;
  lastUsedAt: Date;
};

export const AI_CONNECTOR_NAMES: Record<AiConnectorAudience, string> = {
  admin: "Testkart admin",
  teacher: "Testkart teacher",
};

/** Must match mcpResourceUrl in helpers/mcpOauth. */
export const aiConnectorUrl = (audience: AiConnectorAudience): string => `${SITE_ORIGIN}/_api/mcp/${audience}`;

export type AiConnectorLinks = {
  url: string;
  name: string;
  /** Opens Claude's Add custom connector dialog with the name and URL filled in. */
  claude: string;
  /** The same dialog on the organisation settings path, for Team and Enterprise owners. */
  claudeOrganisation: string;
  /** The published Testkart listing in Claude's directory, which replaces the custom connector setup. */
  claudePlugin: string | null;
  chatgpt: string;
  /** The published Testkart plugin in ChatGPT's directory, which replaces the developer-mode setup. */
  chatgptPlugin: string | null;
  perplexity: string;
};

const CLAUDE_PLUGINS: Record<AiConnectorAudience, string | null> = {
  admin: null,
  teacher: "https://claude.ai/directory/testkart-teacher",
};

const CHATGPT_PLUGINS: Record<AiConnectorAudience, string | null> = {
  admin: null,
  teacher: "https://chatgpt.com/plugins/plugin_asdk_app_6af6a8511eb481919b9683c8fc3c675f",
};

export const aiConnectorLinks = (audience: AiConnectorAudience): AiConnectorLinks => {
  const url = aiConnectorUrl(audience);
  const name = AI_CONNECTOR_NAMES[audience];
  const prefill = `modal=add-custom-connector&connectorName=${encodeURIComponent(name)}&connectorUrl=${encodeURIComponent(url)}`;

  return {
    url,
    name,
    claude: `https://claude.ai/customize/connectors?${prefill}`,
    claudeOrganisation: `https://claude.ai/admin-settings/connectors?${prefill}`,
    claudePlugin: CLAUDE_PLUGINS[audience],
    chatgpt: "https://chatgpt.com/plugins",
    chatgptPlugin: CHATGPT_PLUGINS[audience],
    perplexity: "https://www.perplexity.ai/account/connectors",
  };
};