import superjson from "superjson";
import { schema } from "./mock-tests_GET.schema";
import { fetchExamNewsMockTests } from "../../helpers/examNewsMockTestsServer";

export async function handle(request: Request) {
  const input = schema.safeParse({ slug: new URL(request.url).searchParams.get("slug") });
  if (!input.success) return new Response(superjson.stringify({ error: "A story is required" }), { status: 400 });
  try {
    return new Response(superjson.stringify(await fetchExamNewsMockTests(input.data.slug)), { headers: { "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Exam news mock tests:", error);
    return new Response(superjson.stringify({ error: "Could not load mock tests" }), { status: 500 });
  }
}