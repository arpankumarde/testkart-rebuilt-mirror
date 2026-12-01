import { OutputType, schema } from "./search_GET.schema";
import superjson from "superjson";
import { searchTeachers } from "../../helpers/searchTeachers";
import { examNewsPublicServer } from "../../helpers/examNewsPublicServer";
import {
  legacySearchPredicates,
  findSearchTests,
  findSearchCourses,
  findSearchBundles,
  findSearchProducts,
  findSearchOrganizations,
} from "../../helpers/siteSearchServer";

// Every category at once with the original loose matching. The shipped mobile app pins this
// surface; the web search page uses search/intents and search/results instead.
export async function handle(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const searchParams = Object.fromEntries(url.searchParams.entries());
    const validation = schema.safeParse(searchParams);

    if (!validation.success) {
      return new Response(
        superjson.stringify({
          error: "Invalid query parameters",
          details: validation.error.flatten(),
        }),
        { status: 400 }
      );
    }

    const { q, limit = 5 } = validation.data;
    const match = legacySearchPredicates(q);

    const [tests, courses, bundles, products, teacherResults, organizations, news] = await Promise.all([
      findSearchTests(match.tests, { limit }),
      findSearchCourses(match.courses, { limit }),
      findSearchBundles(match.bundles, { limit }),
      findSearchProducts(match.products, { limit }),
      searchTeachers({ q, limit }),
      findSearchOrganizations(match.organizations, { limit }),
      examNewsPublicServer.searchCards(q, limit),
    ]);

    const totalResults =
      tests.length +
      courses.length +
      bundles.length +
      products.length +
      teacherResults.teachers.length +
      organizations.length +
      news.length;

    const output: OutputType = {
      tests,
      courses,
      bundles,
      products,
      teachers: teacherResults.teachers,
      organizations,
      news,
      teacherTotal: teacherResults.total,
      totalResults,
    };

    return new Response(superjson.stringify(output), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error during homepage search:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(
      superjson.stringify({
        error: "Failed to perform search",
        details: errorMessage,
      }),
      { status: 500 }
    );
  }
}
