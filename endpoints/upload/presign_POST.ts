import { schema, OutputType } from "./presign_POST.schema";
import superjson from "superjson";
import { getUploaderSession } from "../../helpers/getUploaderSession";
import { getObjectUrl, getPresignedUploadUrl, isPrivateKey } from "../../helpers/r2Client";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import { validateUploadSize, validateUploadType } from "../../helpers/uploadSizeValidation";
import { recordUploadedFile } from "../../helpers/r2FileOwnership";
import { kycKindForFolder, newKycKey } from "../../helpers/kycImage";
import { getRelayUploadUrl, resolveUploadRoute } from "../../helpers/uploadRelay";

export async function handle(request: Request) {
  try {
    // Requires a logged-in user (teacher/student) or a logged-in admin
    const session = await getUploaderSession(request);

    const json = superjson.parse(await request.text());
    const validatedInput = schema.parse(json);

    const typeValidationResponse = validateUploadType(
      validatedInput.folder,
      validatedInput.contentType,
      validatedInput.fileName
    );
    if (typeValidationResponse) return typeValidationResponse;

    // Validate file size against upload limits
    const sizeValidationResponse = await validateUploadSize(
      validatedInput.folder,
      validatedInput.contentType,
      validatedInput.fileSize
    );
    if (sizeValidationResponse) return sizeValidationResponse;

    // Sanitize the file name to prevent tricky paths or encoding issues
    const safeFileName = validatedInput.fileName.replace(/[^a-zA-Z0-9.-]/g, "_");
    
    // Generate a unique key with a UUID and file extension
    const sanitizedFolder = validatedInput.folder.replace(/^\/+/, '').replace(/\/+$/, '');
    const dotIndex = safeFileName.lastIndexOf('.');
    const ext = dotIndex > 0 ? safeFileName.substring(dotIndex + 1) : null;

    // PAN card images go under the uploader's own kyc/ prefix, which the public domain does not serve
    const kycKind = kycKindForFolder(sanitizedFolder);
    if (isPrivateKey(`${sanitizedFolder}/`) && (!kycKind || session.kind !== "user" || session.user.role !== kycKind)) {
      return new Response(
        superjson.stringify({ error: "PAN card images can only be uploaded from your own bank details form." }),
        { status: 403 }
      );
    }
    const key =
      kycKind && session.kind === "user"
        ? newKycKey(kycKind, session.ownerUserId, ext)
        : ext
          ? `${sanitizedFolder}/${crypto.randomUUID()}.${ext}`
          : `${sanitizedFolder}/${crypto.randomUUID()}`;

    // The PUT URL (straight to R2, or through Testkart's upload relay), and the link to show the file
    // (a short-lived one for private keys)
    const route = resolveUploadRoute(validatedInput.route);
    const presignedUrl =
      route === "relay"
        ? getRelayUploadUrl(key, validatedInput.contentType, validatedInput.fileSize)
        : await getPresignedUploadUrl(key, validatedInput.contentType);
    const publicUrl = await getObjectUrl(key);

    // Recorded so only this uploader can later delete the key
    await recordUploadedFile(key, session.kind === "user" ? session.ownerUserId : null);

    return new Response(superjson.stringify({ presignedUrl, key, publicUrl, route } satisfies OutputType), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: "User not authenticated" }), { status: 401 });
    }
    
    console.error("Presign generation failed:", error);
    const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), { status: 400 });
  }
}