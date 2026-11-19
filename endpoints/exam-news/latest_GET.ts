import superjson from "superjson";
import { schema, OutputType } from "./latest_GET.schema";
import { examNewsPublicServer } from "../../helpers/examNewsPublicServer";

export async function handle(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const input = schema.parse({
      exam: params.get("exam") || undefined,
      limit: params.get("limit") ? Number(params.get("limit")) : undefined,
    });
    const result = await examNewsPublicServer.fetchLatest(input.exam, input.limit);
    return new Response(superjson.stringify(result satisfies OutputType));
  } catch (error) {
    console.error("Error loading latest exam news:", error);
    return new Response(superjson.stringify({ error: "Could not load exam news" }), { status: 400 });
  }
}