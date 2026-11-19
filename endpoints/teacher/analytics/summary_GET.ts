import { computeTeacherAnalyticsSummary } from "../../../helpers/teacherAnalyticsCompute";
import {
  analyticsJson,
  analyticsErrorResponse,
  resolveAnalyticsTeacher,
} from "../../../helpers/teacherAnalyticsAccess";
import { schema } from "./summary_GET.schema";

export async function handle(request: Request): Promise<Response> {
  try {
    const access = await resolveAnalyticsTeacher(request);
    if (access.denied) return access.denied;

    const url = new URL(request.url);
    const { range } = schema.parse({ range: url.searchParams.get("range") ?? undefined });
    return analyticsJson(await computeTeacherAnalyticsSummary(access.teacherId, range));
  } catch (error) {
    return analyticsErrorResponse("summary", error);
  }
}