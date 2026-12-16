import { sql } from "kysely";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { schema, type OutputType } from "./search_GET.schema";
export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);
    const { days } = schema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const result = await sql<{ total: string; firstDay: string | null; daily: OutputType["daily"]; topics: OutputType["topics"] }>`
      WITH period AS MATERIALIZED (
        SELECT day, topic, searches FROM search_demand_daily
        WHERE day BETWEEN (now() AT TIME ZONE 'Asia/Kolkata')::date - ${days-1}::integer
          AND (now() AT TIME ZONE 'Asia/Kolkata')::date
      ), ranked AS (
        SELECT topic, sum(searches)::bigint AS count FROM period
        GROUP BY topic HAVING sum(searches) > 0 ORDER BY count DESC, topic LIMIT 100
      ), trend AS (
        SELECT day::text AS date, sum(searches)::bigint AS count FROM period GROUP BY day ORDER BY day
      )
      SELECT coalesce((SELECT sum(searches) FROM period), 0)::text AS total,
        (SELECT min(day)::text FROM period) AS first_day,
        coalesce((SELECT json_agg(trend ORDER BY date) FROM trend), '[]'::json) AS daily,
        coalesce((SELECT json_agg(ranked ORDER BY count DESC, topic) FROM ranked), '[]'::json) AS topics
    `.execute(db);
    const row = result.rows[0];
    const total = Number(row?.total ?? 0);
    const ranked = row?.topics ?? [];
    const output: OutputType = {
      days, total, hidden: total - ranked.reduce((sum, topic) => sum + topic.count, 0),
      firstDay: row?.firstDay ?? null,
      daily: row?.daily ?? [],
      topics: ranked,
    };
    return Response.json(output, {headers: {"Cache-Control": "private, no-store"}});
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    return Response.json({error: "Unable to load search report"}, {status: name === "NotAuthenticatedError" ? 401 : name === "ForbiddenError" ? 403 : name === "ZodError" ? 400 : 500});
  }
}
