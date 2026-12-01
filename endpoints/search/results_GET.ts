import superjson from "superjson";
import { schema, type OutputType } from "./results_GET.schema";
import {
  resolveSearchTopic,
  contentMatchesTopic,
  bundleMatchesTopic,
  teachesTopic,
  organizationMatchesTopic,
  newsMatchesTopic,
  titleHasQuery,
  findSearchTests,
  findSearchCourses,
  findSearchProducts,
  findSearchBundles,
  findSearchOrganizations,
} from "../../helpers/siteSearchServer";
import { searchTeachers } from "../../helpers/searchTeachers";
import { examNewsPublicServer } from "../../helpers/examNewsPublicServer";

const empty = (): OutputType => ({
  tests: [],
  courses: [],
  bundles: [],
  products: [],
  teachers: [],
  organizations: [],
  news: [],
});

// The search page's results for one intent. Counts per intent come from search/intents.
export async function handle(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const validation = schema.safeParse(Object.fromEntries(url.searchParams.entries()));
    if (!validation.success) {
      return new Response(superjson.stringify({ error: validation.error.issues[0]?.message ?? "Invalid search" }), {
        status: 400,
      });
    }

    const { q, intent, limit } = validation.data;
    const topic = await resolveSearchTopic(q);
    const output = empty();

    if (intent === "prepare") {
      const [tests, courses, products, bundles] = await Promise.all([
        findSearchTests(contentMatchesTopic("test", "mockTests", topic), {
          limit,
          relevance: titleHasQuery("mockTests.title", topic),
        }),
        findSearchCourses(contentMatchesTopic("course", "courses", topic), {
          limit,
          relevance: titleHasQuery("courses.title", topic),
        }),
        findSearchProducts(contentMatchesTopic("notes", "digitalProducts", topic), {
          limit,
          relevance: titleHasQuery("digitalProducts.title", topic),
        }),
        findSearchBundles(bundleMatchesTopic(topic), { limit, relevance: titleHasQuery("courseBundles.title", topic) }),
      ]);
      Object.assign(output, { tests, courses, products, bundles });
    } else if (intent === "tutor") {
      const [teacherResults, organizations] = await Promise.all([
        searchTeachers({ q: topic.q, limit, teaching: teachesTopic("teachers.id", topic) }),
        findSearchOrganizations(organizationMatchesTopic(topic), { limit }),
      ]);
      Object.assign(output, { teachers: teacherResults.teachers, organizations });
    } else {
      output.news = await examNewsPublicServer.searchMatchingCards(newsMatchesTopic(topic), limit);
    }

    return new Response(superjson.stringify(output), {
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=60" },
    });
  } catch (error) {
    console.error("[search/results_GET] Error:", error);
    return new Response(superjson.stringify({ error: "Search failed" }), { status: 500 });
  }
}
