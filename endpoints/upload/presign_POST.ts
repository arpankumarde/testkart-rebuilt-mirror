import { schema, OutputType } from "./presign_POST.schema";
import superjson from "superjson";
import { getUploaderSession } from "../../helpers/getUploaderSession";
import { getObjectUrl, getPresignedUploadUrl, isPrivateKey } from "../../helpers/r2Client";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import { validateUploadSize, validateUploadType } from "../../helpers/uploadSizeValidation";
import { recordUploadedFile } from "../../helpers/r2FileOwnership";
import { kycKindForFolder, newKycKey } from "../../helpers/kycImage";
import { getRelayUploadUrl, resolveUploadRoute } from "../../helpers/uploadRelay";
import { checkUploadTarget, isAdminOnlyUploadFolder } from "../../helpers/uploadFolderPolicy";
import { claimStoreFileKey } from "../../helpers/storeFileKey";
import { STORE_FILE_FOLDER } from "../../helpers/storePosts";

export async function handle(request: Request) {
  try {
    const json = superjson.parse(await request.text());
    const validatedInput = schema.parse(json);
    // Editorial uploads must use the admin cookie, not an unrelated user session.
    const session = await getUploaderSession(request, isAdminOnlyUploadFolder(validatedInput.folder));

    // Only the app's own folders and file types; the key's folder, extension and stored type all come from here
    const target = checkUploadTarget({
      folder: validatedInput.folder,
      contentType: validatedInput.contentType,
      fileName: validatedInput.fileName,
      isAdmin: session.kind === "admin",
    });
    if (!target.ok) return new Response(superjson.stringify({ error: target.error }), { status: 400 });
    const { folder, contentType, extension } = target;

    const typeValidationResponse = validateUploadType(folder, contentType, validatedInput.fileName);
    if (typeValidationResponse) return typeValidationResponse;

    const sizeValidationResponse = await validateUploadSize(folder, contentType, validatedInput.fileSize);
    if (sizeValidationResponse) return sizeValidationResponse;

    // PAN card images go under the uploader's own kyc/ prefix, which the public domain does not serve
    const kycKind = kycKindForFolder(folder);
    if (isPrivateKey(`${folder}/`) && (!kycKind || session.kind !== "user" || session.user.role !== kycKind)) {
      return new Response(
        superjson.stringify({ error: "PAN card images can only be uploaded from your own bank details form." }),
        { status: 403 }
      );
    }
    const key =
      kycKind && session.kind === "user"
        ? newKycKey(kycKind, session.ownerUserId, extension)
        : folder === STORE_FILE_FOLDER
          ? await claimStoreFileKey(session, validatedInput.fileName, extension)
          : `${folder}/${crypto.randomUUID()}.${extension}`;

    // The PUT URL (straight to R2, or through Testkart's upload relay), signed for contentType, and the link to
    // show the file (a short-lived one for private keys)
    const route = resolveUploadRoute(validatedInput.route);
    const presignedUrl =
      route === "relay"
        ? getRelayUploadUrl(key, contentType, validatedInput.fileSize)
        : await getPresignedUploadUrl(key, contentType);
    const publicUrl = await getObjectUrl(key);

    // Recorded so only this uploader can later delete the key
    await recordUploadedFile(key, session.kind === "user" ? session.ownerUserId : null);

    return new Response(superjson.stringify({ presignedUrl, key, publicUrl, route, contentType } satisfies OutputType), {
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