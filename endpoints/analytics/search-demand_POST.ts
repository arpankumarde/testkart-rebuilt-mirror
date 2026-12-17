import { sql } from "kysely";
import { db } from "../../helpers/db";
import { searchDemandEntryKey } from "../../helpers/searchDemand";
import { schema } from "./search-demand_POST.schema";
const accepted = () => Response.json({ ok: true });
export async function handle(request: Request): Promise<Response> {
  // Public write-only, bounded, same-site batch. No authentication lookup or raw event storage.
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "same-site") return accepted();
  if (!request.headers.get("content-type")?.includes("application/json")) return accepted();
  if (Number(request.headers.get("content-length") ?? 0) > 5000) return accepted();
  try {
    const body = await request.text();
    if (body.length > 5000) return accepted();
    const input = schema.safeParse(JSON.parse(body));
    if (!input.success) return accepted();
    const counts = new Map<string, number>();
    for (const entry of input.data.entries) {
      const label = searchDemandEntryKey(entry);
      if (!label) continue;
      counts.set(label, (counts.get(label) ?? 0) + entry.count);
    }
    if (!counts.size) return accepted();
    await sql`
      INSERT INTO search_demand_daily (day, topic, searches)
      VALUES ${sql.join([...counts].sort(([a], [b]) => a.localeCompare(b)).map(([label, n]) => sql`((now() AT TIME ZONE 'Asia/Kolkata')::date, ${label}, ${n})`))}
      ON CONFLICT (day, topic) DO UPDATE SET searches = LEAST(search_demand_daily.searches + EXCLUDED.searches, 1000000)
    `.execute(db);
    // Opportunistic retention: no cron, no idle database wake-ups.
    if (Math.random() < 0.01) await sql`DELETE FROM search_demand_daily WHERE day < (now() AT TIME ZONE 'Asia/Kolkata')::date - 89`.execute(db).catch(() => {});
  } catch {
    // Analytics must never interrupt normal searching. Do not log query content.
    console.warn("Search demand batch could not be processed");
    return Response.json({ ok: false }, { status: 503 });
  }
  return accepted();
}
