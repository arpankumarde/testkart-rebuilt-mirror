import { schema, OutputType } from "./upload-resume_POST.schema";
import superjson from "superjson";
import { ZodError } from "zod";
import { getPresignedUploadUrl, getPublicUrl } from "../../helpers/r2Client";
import { verifyTurnstileToken } from "../../helpers/verifyTurnstileToken";
import { getClientIp } from "../../helpers/getClientIp";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const PRESIGN_EXPIRY_SECONDS = 600;
const ALLOWED_CONTENT_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
];

export async function handle(request: Request) {
  try {
    const json = superjson.parse(await request.text());
    const validatedInput = schema.parse(json);

    // The careers form is public, so every presign needs a fresh Turnstile
    // token; tokens are single-use, which also caps the request rate.
    const turnstile = await verifyTurnstileToken(
      validatedInput.turnstileToken,
      getClientIp(request)
    );
    if (turnstile.status === "invalid") {
      return new Response(
        superjson.stringify({
          error:
            "We could not confirm the request came from a person. Please reload the page and try again.",
        }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }

    if (!ALLOWED_CONTENT_TYPES.includes(validatedInput.contentType)) {
      return new Response(
        superjson.stringify({
          error: "Invalid file type. Only PDF, DOC, DOCX, JPG, and PNG are allowed.",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    if (validatedInput.fileSize > MAX_FILE_SIZE) {
      return new Response(
        superjson.stringify({ error: "File size exceeds the 10MB limit." }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const safeFileName = validatedInput.fileName.replace(/[^a-zA-Z0-9.-]/g, "_");
    const dotIndex = safeFileName.lastIndexOf(".");
    const ext = dotIndex > 0 ? safeFileName.substring(dotIndex + 1) : null;
    const key = ext
      ? `resumes/${crypto.randomUUID()}.${ext}`
      : `resumes/${crypto.randomUUID()}`;

    // The declared size is signed into the URL, so the PUT cannot exceed it.
    const presignedUrl = await getPresignedUploadUrl(
      key,
      validatedInput.contentType,
      PRESIGN_EXPIRY_SECONDS,
      validatedInput.fileSize
    );
    const publicUrl = getPublicUrl(key);

    return new Response(
      superjson.stringify({
        presignedUrl,
        key,
        publicUrl,
      } satisfies OutputType),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Presign generation failed:", error);
    const message =
      error instanceof ZodError ? "Invalid input." : "Could not prepare the upload.";
    return new Response(superjson.stringify({ error: message }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
}