import superjson from "superjson";
import { ZodError } from "zod";
import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";
import { fetchTeacherProfileServer, TeacherNotFoundError } from "../../../helpers/fetchTeacherProfileServer";
import { featuredCandidates, featuredKey } from "../../../helpers/teacherFeaturedShared";
import { replaceFeaturedResources } from "../../../helpers/teacherFeaturedResources";
import { schema, OutputType } from "./save_POST.schema";

const json = (body: unknown, status = 200) =>
  new Response(superjson.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/*
 * Saves the teacher's hand-picked Featured resources. Only items their public
 * profile lists can be picked, so the list is checked against that same payload.
 */
export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId, teacherRole } = await getServerUserSession(request);
    if (user.role !== "teacher") return json({ error: "Unauthorized" }, 403);
    if (teacherRole === "manager") {
      return json({ error: "Only the account owner can change the public profile." }, 403);
    }

    const { items } = schema.parse(superjson.parse(await request.text()));

    const keys = items.map((item) => featuredKey(item.kind, item.id));
    if (new Set(keys).size !== keys.length) return json({ error: "A resource is picked twice." }, 400);

    if (items.length > 0) {
      const teacher = await db
        .selectFrom("teachers")
        .select(["slug"])
        .where("id", "=", effectiveTeacherId)
        .executeTakeFirst();
      if (!teacher?.slug) {
        return json({ error: "Choose a profile address under Links before featuring resources." }, 400);
      }
      const profile = await fetchTeacherProfileServer(teacher.slug);
      const eligible = new Set(featuredCandidates(profile).map((candidate) => candidate.key));
      if (keys.some((key) => !eligible.has(key))) {
        return json({ error: "One of these resources is no longer published on your page. Refresh and pick again." }, 400);
      }
    }

    await db.transaction().execute((trx) => replaceFeaturedResources(trx, effectiveTeacherId, items));

    return json({ featured: items } satisfies OutputType);
  } catch (error) {
    if (error instanceof NotAuthenticatedError) return json({ error: "Not authenticated" }, 401);
    if (error instanceof TeacherNotFoundError) {
      return json({ error: "Your public page is not live, so nothing can be featured yet." }, 400);
    }
    if (error instanceof ZodError) return json({ error: error.issues[0]?.message ?? "Invalid request" }, 400);
    console.error("Error saving featured resources:", error);
    return json({ error: "Could not save your featured resources." }, 500);
  }
}