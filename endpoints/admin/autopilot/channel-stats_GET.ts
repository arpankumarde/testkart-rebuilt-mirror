import superjson from "superjson";
import { ZodError } from "zod";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { getAutopilotChannelStats } from "../../../helpers/autopilotChannelStats";
import { schema, OutputType } from "./channel-stats_GET.schema";

/** Admin (autopilot module): spend and conversions per autopilot channel for an IST date range. */
export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);
    const url = new URL(request.url);
    const parsed = schema.safeParse({ from: url.searchParams.get("from"), to: url.searchParams.get("to") });
    if (!parsed.success) throw parsed.error;
    const data = await getAutopilotChannelStats(parsed.data.from, parsed.data.to);
    return new Response(superjson.stringify(data satisfies OutputType), {
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return new Response(superjson.stringify({ error: error.issues[0]?.message ?? "Pick valid dates" }), { status: 400 });
    }
    const message = error instanceof Error ? error.message : "Could not load the channel figures";
    const status = /authenticat/i.test(message) ? 401 : /access/i.test(message) ? 403 : 500;
    if (status === 500) console.error("Autopilot channel stats failed:", error);
    return new Response(superjson.stringify({ error: status === 500 ? "Could not load the channel figures" : message }), { status });
  }
}