import superjson from "superjson";
import { getAdminServerSessionOrThrow } from "../../../../helpers/getAdminSession";
import { claudeText, ClaudeTextError, type ClaudeFailure } from "../../../../helpers/claudeText";
import { CLAUDE_TASK_MODELS, CLAUDE_TASK_TEXT } from "../../../../helpers/aiModels";
import { schema, OutputType } from "./test_POST.schema";

const FAILURE_TEXT: Record<ClaudeFailure, string> = {
  no_balance: "The Claude account is out of credits. Add credits in the Claude Console, then test again.",
  key_rejected: "Claude did not accept the API key. Check that it was copied in full and is still active.",
  not_configured: "The Claude API key has not been added yet.",
  refused: "Claude declined the test question. Try again.",
  outage: "Claude did not answer. Try again in a minute.",
};

/** Admin (settings module): checks Claude works before switching to it. Nothing is saved. */
export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);
    schema.parse(superjson.parse(await request.text()));
    const started = Date.now();
    const replies = await Promise.all(
      (["main", "small"] as const).map(async (task) => {
        const text = await claudeText({
          model: CLAUDE_TASK_MODELS[task],
          messages: [{ role: "user", content: "In one short sentence, wish a student luck for their SSC CGL exam." }],
          maxTokens: 200,
          timeoutMs: 30000,
        });
        return { label: CLAUDE_TASK_TEXT[task].label, text, ms: Date.now() - started };
      })
    );
    return new Response(superjson.stringify({ replies } satisfies OutputType));
  } catch (error) {
    if (error instanceof ClaudeTextError) {
      console.error(`Claude test failed (${error.reason}):`, error.message);
      return new Response(superjson.stringify({ error: FAILURE_TEXT[error.reason] }), { status: 400 });
    }
    const message = error instanceof Error ? error.message : "The test failed";
    const status = /authenticat/i.test(message) ? 401 : /access/i.test(message) ? 403 : 400;
    return new Response(superjson.stringify({ error: message }), { status });
  }
}