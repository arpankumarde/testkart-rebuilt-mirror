import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { getAiProviderSettings } from "../../../helpers/getAiProviderSettings";
import { getClaudeApiKey } from "../../../helpers/claudeText";
import { OutputType } from "./ai-provider_GET.schema";
import superjson from "superjson";

export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);

    const responseData: OutputType = {
      ...(await getAiProviderSettings()),
      deepseekConfigured: !!process.env.DEEPSEEK_API_KEY,
      claudeConfigured: !!getClaudeApiKey(),
    };

    return new Response(superjson.stringify(responseData), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Failed to get AI provider setting:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 500,
    });
  }
}