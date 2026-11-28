import superjson from "superjson";
import { schema } from "./educators_GET.schema";
import { fetchExamEducatorsServer } from "../../helpers/fetchExamEducatorsServer";

export async function handle(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const { examSlug } = schema.parse({ examSlug: url.searchParams.get("examSlug") });
    const output = await fetchExamEducatorsServer(examSlug);
    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("[exams/educators_GET] Error:", error);
    const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), { status: 500 });
  }
}