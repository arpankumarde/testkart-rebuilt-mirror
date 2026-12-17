import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { schema, type OutputType } from "./bulk-context_GET.schema";
import superjson from "superjson";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId } = await getServerUserSession(request);
    if (user.role !== "teacher" && user.role !== "admin") return new Response(superjson.stringify({ error: "Unauthorized" }), { status: 403 });
    const { packageId, sourceItemId } = schema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const series = await db.selectFrom("mockTests").select("id").where("id", "=", packageId)
      .where("teacherId", "=", effectiveTeacherId).where("deletedAt", "is", null)
      .where(eb => eb.not(eb.exists(eb.selectFrom("liveTests").select("id").whereRef("liveTests.mockTestId", "=", "mockTests.id")))).executeTakeFirst();
    if (!series) return new Response(superjson.stringify({ allowed: false, destinations: [] } satisfies OutputType));
    const items = await db.selectFrom("mockTestItems").select(["id", "title"])
      .select(eb => eb.exists(eb.selectFrom("testAttempts").select("id").whereRef("testAttempts.testId", "=", "mockTestItems.id")).as("hasAttempts"))
      .where("packageId", "=", packageId).where("deletedAt", "is", null).orderBy("orderIndex").orderBy("id").execute();
    const source = items.find(item => item.id === sourceItemId);
    if (!source) return new Response(superjson.stringify({ allowed: false, destinations: [] } satisfies OutputType));
    if (source.hasAttempts) return new Response(superjson.stringify({ allowed: false, reason: "Bulk editing is unavailable after students have attempted this test, to protect their results.", destinations: [] } satisfies OutputType));
    const targets = items.filter(item => item.id !== sourceItemId);
    const subjects = targets.length ? await db.selectFrom("testItemSubjects").select(["id", "testItemId", "subjectName"])
      .where("testItemId", "in", targets.map(item => item.id)).orderBy("orderIndex").orderBy("id").execute() : [];
    return new Response(superjson.stringify({ allowed: true, destinations: targets.map(item => ({ ...item, hasAttempts: Boolean(item.hasAttempts), subjects: subjects.filter(s => s.testItemId === item.id).map(s => ({ id: s.id, subjectName: s.subjectName })) })) } satisfies OutputType), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "Could not load tests." }), { status: 400 });
  }
}