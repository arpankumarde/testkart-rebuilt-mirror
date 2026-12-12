import superjson from "superjson";
import { schema, type OutputType } from "./download_POST.schema";
import { resolveReaderDocument, ReaderAccessError, readerErrorResponse } from "../../../helpers/readerDocuments";
import { extractR2Key } from "../../../helpers/extractR2Key";
import { getSignedDownloadUrl } from "../../../helpers/r2Client";
import { canDownloadCoursePdf } from "../../../helpers/coursePdfDownloadPolicy";

const expiresInSeconds = 300;

export async function handle(request: Request): Promise<Response> {
  try {
    const input = schema.safeParse(superjson.parse(await request.text()));
    if (!input.success) return new Response(superjson.stringify({ error: "Invalid PDF lesson." }), { status: 400 });
    const document = await resolveReaderDocument(request, { type: "lesson", ...input.data });
    // The reader resolver verifies the lesson's course, PDF type, student identity and active enrollment.
    // Recheck the current teacher permission, regardless of auth transport; no link for legacy or off.
    if (!canDownloadCoursePdf(document.allowDownload, document.viewer?.role)) {
      throw new ReaderAccessError(403, "Downloads are turned off for this lesson. You can still read it in the course reader.");
    }
    const base = document.title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 150);
    const downloadUrl = await getSignedDownloadUrl(extractR2Key(document.sourceUrl), expiresInSeconds, `${base || "course-lesson"}.pdf`);
    return new Response(superjson.stringify({
      downloadUrl, expiresAt: new Date(Date.now() + expiresInSeconds * 1000).toISOString(),
    } satisfies OutputType), { headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" } });
  } catch (error) {
    return readerErrorResponse(error, "Error downloading course PDF");
  }
}

