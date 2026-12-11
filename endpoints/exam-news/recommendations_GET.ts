import superjson from "superjson";
import { schema } from "./recommendations_GET.schema";
import { fetchExamNewsRecommendations } from "../../helpers/examNewsRecommendationsServer";

export async function handle(request: Request) {
  const input = schema.safeParse({ exam: new URL(request.url).searchParams.get("exam") });
  if (!input.success) return new Response(superjson.stringify({ error: "An exam is required" }), { status: 400 });
  try {
    return new Response(superjson.stringify(await fetchExamNewsRecommendations(input.data.exam)), { headers: { "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Exam news recommendations:", error);
    return new Response(superjson.stringify({ error: "Could not load recommendations" }), { status: 500 });
  }
}