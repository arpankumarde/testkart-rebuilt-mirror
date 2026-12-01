import superjson from "superjson";
import { schema, type OutputType } from "./intents_GET.schema";
import {
  resolveSearchTopic,
  contentMatchesTopic,
  bundleMatchesTopic,
  teachesTopic,
  organizationMatchesTopic,
  newsMatchesTopic,
  countSearchTests,
  countSearchCourses,
  countSearchProducts,
  countSearchBundles,
  countSearchOrganizations,
} from "../../helpers/siteSearchServer";
import { searchTeachers } from "../../helpers/searchTeachers";
import { examNewsPublicServer } from "../../helpers/examNewsPublicServer";

// What a query is about and how much each intent (prepare, tutor, news) holds, so the search page
// can ask the student which one they mean before listing anything.
export async function handle(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const validation = schema.safeParse(Object.fromEntries(url.searchParams.entries()));
    if (!validation.success) {
      return new Response(superjson.stringify({ error: validation.error.issues[0]?.message ?? "Invalid search" }), {
        status: 400,
      });
    }

    const topic = await resolveSearchTopic(validation.data.q);
    const [tests, courses, notes, bundles, teachers, organizations, news] = await Promise.all([
      countSearchTests(contentMatchesTopic("test", "mockTests", topic)),
      countSearchCourses(contentMatchesTopic("course", "courses", topic)),
      countSearchProducts(contentMatchesTopic("notes", "digitalProducts", topic)),
      countSearchBundles(bundleMatchesTopic(topic)),
      searchTeachers({ q: topic.q, limit: 1, teaching: teachesTopic("teachers.id", topic) }).then((r) => r.total),
      countSearchOrganizations(organizationMatchesTopic(topic)),
      examNewsPublicServer.countMatching(newsMatchesTopic(topic)),
    ]);

    const output: OutputType = {
      label: topic.label,
      exams: topic.exams,
      counts: {
        prepare: { tests, courses, notes, bundles, total: tests + courses + notes + bundles },
        tutor: { teachers, organizations, total: teachers + organizations },
        news: { total: news },
      },
    };
    return new Response(superjson.stringify(output), {
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=60" },
    });
  } catch (error) {
    console.error("[search/intents_GET] Error:", error);
    return new Response(superjson.stringify({ error: "Search failed" }), { status: 500 });
  }
}
