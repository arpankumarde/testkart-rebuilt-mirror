import superjson from "superjson";
import { db } from "../../helpers/db";
import { activeAccessSql } from "../../helpers/accessPlansServer";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { sanitizeHtml } from "../../helpers/sanitizeHtml";
import { schema, type OutputType } from "./note-text_GET.schema";

const reply = (body: unknown, status = 200) =>
  new Response(superjson.stringify(body), {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

// Who may read a text note: anyone for a free-preview text of a published
// note; otherwise a buyer, the teacher who owns the note, or an admin.
export async function handle(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const parsed = schema.safeParse(Object.fromEntries(url.searchParams.entries()));
    if (!parsed.success) return reply({ error: "Invalid note or text id." }, 400);
    const { productId, textId } = parsed.data;

    const text = await db
      .selectFrom("digitalProductTexts")
      .innerJoin("digitalProducts", "digitalProducts.id", "digitalProductTexts.productId")
      .select([
        "digitalProductTexts.id",
        "digitalProductTexts.title",
        "digitalProductTexts.content",
        "digitalProductTexts.isPreview",
        "digitalProducts.status",
        "digitalProducts.teacherId",
      ])
      .where("digitalProductTexts.id", "=", textId)
      .where("digitalProductTexts.productId", "=", productId)
      .executeTakeFirst();
    if (!text) return reply({ error: "This text is not part of the study notes." }, 404);

    const output: OutputType = { id: text.id, title: text.title, content: sanitizeHtml(text.content) };
    if (text.isPreview && text.status === "published") return reply(output);

    let viewer: Awaited<ReturnType<typeof getServerUserSession>>;
    try {
      viewer = await getServerUserSession(request);
    } catch (error) {
      if (error instanceof Error && error.name === "NotAuthenticatedError") {
        return reply({ error: "Sign in and buy these notes to read this text." }, 401);
      }
      throw error;
    }

    const { user, effectiveTeacherId } = viewer;
    if (user.role === "admin" || (user.role === "teacher" && effectiveTeacherId === text.teacherId)) {
      return reply(output);
    }
    const purchase = await db
      .selectFrom("digitalProductPurchases")
      .select("id")
      .where("productId", "=", productId)
      .where("studentId", "=", user.id)
      .where(activeAccessSql("digitalProductPurchases.accessExpiresAt"))
      .executeTakeFirst();
    if (!purchase) return reply({ error: "Buy these notes to read this text." }, 403);
    return reply(output);
  } catch (error) {
    console.error("Error loading a study note text:", error);
    return reply({ error: "This text could not be loaded." }, 500);
  }
}