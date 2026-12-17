import { sql } from "kysely";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { resolveSearchReportRange, schema, type OutputType } from "./search_GET.schema";
import { searchReportRangeDays } from "../../../helpers/searchReportDateRange";
export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);
    const range = resolveSearchReportRange(schema.parse(Object.fromEntries(new URL(request.url).searchParams)));
    const days = searchReportRangeDays(range);
    const result = await sql<{ total: string; queryTotal: string; firstDay: string | null; firstQueryDay: string | null; daily: OutputType["daily"]; queries: OutputType["queries"]; topics: OutputType["topics"] }>`
      WITH period AS MATERIALIZED (
        SELECT day, topic, searches FROM search_demand_daily
        WHERE day BETWEEN ${range.startDate}::date AND ${range.endDate}::date
      ), ranked AS (
        SELECT topic, sum(searches)::bigint AS count FROM period
        WHERE topic NOT LIKE 'query:%'
        GROUP BY topic HAVING sum(searches) > 0 ORDER BY count DESC, topic LIMIT 100
      ), ranked_queries AS (
        SELECT substring(topic FROM 7) AS query, sum(searches)::bigint AS count FROM period
        WHERE topic LIKE 'query:%'
        GROUP BY topic HAVING sum(searches) > 0 ORDER BY count DESC, query LIMIT 100
      ), trend AS (
        SELECT day::text AS date, sum(searches)::bigint AS count FROM period GROUP BY day ORDER BY day
      )
      SELECT coalesce((SELECT sum(searches) FROM period), 0)::text AS total,
        (SELECT min(day)::text FROM period) AS first_day,
        coalesce((SELECT sum(searches) FROM period WHERE topic LIKE 'query:%'), 0)::text AS query_total,
        (SELECT min(day)::text FROM period WHERE topic LIKE 'query:%') AS first_query_day,
        coalesce((SELECT json_agg(trend ORDER BY date) FROM trend), '[]'::json) AS daily,
        coalesce((SELECT json_agg(ranked_queries ORDER BY count DESC, query) FROM ranked_queries), '[]'::json) AS queries,
        coalesce((SELECT json_agg(ranked ORDER BY count DESC, topic) FROM ranked), '[]'::json) AS topics
    `.execute(db);
    const row = result.rows[0];
    const total = Number(row?.total ?? 0);
    const queryTotal = Number(row?.queryTotal ?? 0);
    const ranked = row?.topics ?? [];
    const queries = row?.queries ?? [];
    const output: OutputType = {
      days, ...range, total, queryTotal, groupedTotal: total - queryTotal,
      hidden: queryTotal - queries.reduce((sum, query) => sum + query.count, 0),
      firstDay: row?.firstDay ?? null,
      firstQueryDay: row?.firstQueryDay ?? null,
      daily: row?.daily ?? [],
      queries,
      topics: ranked,
    };
    return Response.json(output, {headers: {"Cache-Control": "private, no-store"}});
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    return Response.json({error: "Unable to load search report"}, {status: name === "NotAuthenticatedError" ? 401 : name === "ForbiddenError" ? 403 : name === "ZodError" ? 400 : 500});
  }
}
