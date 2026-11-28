import superjson from "superjson";
import { listOpenLiveCourses } from "../../helpers/openLiveCoursesServer";
import { schema, type OutputType } from "./list_GET.schema";

/** Published live courses still taking enrolments, soonest start first. */
export async function handle(request: Request) {
  try {
    const url = new URL(request.url);
    const input = schema.parse(Object.fromEntries(url.searchParams.entries()));
    const output: OutputType = await listOpenLiveCourses(input);
    return new Response(superjson.stringify(output), {
      headers: { "Cache-Control": "public, max-age=60" },
    });
  } catch (error) {
    console.error("Error listing live courses:", error);
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "Unknown error" }), { status: 400 });
  }
}