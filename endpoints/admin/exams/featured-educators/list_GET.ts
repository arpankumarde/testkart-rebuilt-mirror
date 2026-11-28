import superjson from "superjson";
import { db } from "../../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../../helpers/getAdminSession";
import {
  FEATURED_EDUCATORS_MAX,
  fetchFeaturedEducatorIds,
  queryExamEducatorCandidates,
} from "../../../../helpers/fetchExamEducatorsServer";
import { schema, type IneligiblePick, type OutputType } from "./list_GET.schema";

export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);

    const url = new URL(request.url);
    const { examId } = schema.parse({ examId: url.searchParams.get("examId") });

    const exam = await db
      .selectFrom("exams")
      .leftJoin("examCategories", "examCategories.id", "exams.categoryId")
      .select([
        "exams.id",
        "exams.examName",
        "exams.fullName",
        "exams.examSlug",
        "examCategories.categoryName",
      ])
      .where("exams.id", "=", examId)
      .executeTakeFirst();

    if (!exam) {
      return new Response(superjson.stringify({ error: "Exam not found." }), { status: 404 });
    }

    const [selectedIds, candidates] = await Promise.all([
      fetchFeaturedEducatorIds(exam.id),
      queryExamEducatorCandidates(exam),
    ]);

    const eligibleIds = new Set(candidates.map((c) => c.id));
    const missingIds = selectedIds.filter((id) => !eligibleIds.has(id));
    let ineligible: IneligiblePick[] = [];
    if (missingIds.length > 0) {
      const rows = await db
        .selectFrom("teachers")
        .select(["id", "displayName", "isActive", "slug"])
        .where("id", "in", missingIds)
        .execute();
      ineligible = rows.map((row) => ({
        id: row.id,
        displayName: row.displayName?.trim() || `Teacher #${row.id}`,
        reason: !row.isActive
          ? "Account deactivated"
          : !row.slug
            ? "No public profile"
            : "No published content in this exam",
      }));
    }

    const output: OutputType = {
      exam: {
        id: exam.id,
        examName: exam.examName,
        fullName: exam.fullName,
        examSlug: exam.examSlug,
        categoryName: exam.categoryName ?? null,
      },
      selectedIds,
      ineligible,
      candidates,
      maxSelected: FEATURED_EDUCATORS_MAX,
    };
    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("[admin/exams/featured-educators/list_GET] Error:", error);
    const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), { status: 500 });
  }
}