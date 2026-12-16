import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { AI_PROVIDER_KEY } from "../../../helpers/getAiProviderSettings";
import { AI_PROVIDER_LABELS } from "../../../helpers/aiModels";
import { getClaudeApiKey } from "../../../helpers/claudeText";
import { schema, OutputType } from "./ai-provider_POST.schema";
import superjson from "superjson";
import { ZodError } from "zod";

export async function handle(request: Request): Promise<Response> {
  try {
    const admin = await getAdminServerSessionOrThrow(request);

        // Permission check is handled per route by getAdminServerSessionOrThrow above

    const json = superjson.parse(await request.text());
    const validatedInput = schema.parse(json);

    const { aiProvider } = validatedInput;
    const configured = aiProvider === "claude" ? getClaudeApiKey() : process.env.DEEPSEEK_API_KEY;
    if (!configured) {
      return new Response(
        superjson.stringify({ error: `Add the ${AI_PROVIDER_LABELS[aiProvider]} API key before switching to it` }),
        { status: 400 }
      );
    }

    const change = { settingValue: aiProvider, updatedAt: new Date(), updatedByAdminId: admin.id };
    await db
      .insertInto("platformSettings")
      .values({ settingKey: AI_PROVIDER_KEY, ...change })
      .onConflict((oc) => oc.column("settingKey").doUpdateSet(change))
      .execute();

    const responseData: OutputType = {
      success: true,
      message: `AI tools now use ${AI_PROVIDER_LABELS[aiProvider]}.`,
    };

    return new Response(superjson.stringify(responseData), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return new Response(
        superjson.stringify({ error: "Invalid input", details: error.errors }),
        { status: 400 }
      );
    }
    console.error("Failed to update AI provider setting:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 500,
    });
  }
}