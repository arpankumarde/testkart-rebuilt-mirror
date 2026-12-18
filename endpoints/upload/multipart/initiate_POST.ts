import { schema, OutputType } from "./initiate_POST.schema";
import superjson from "superjson";
import { getUploaderSession } from "../../../helpers/getUploaderSession";
import { createMultipartUpload, getObjectUrl, getPresignedPartUrl, isPrivateKey } from "../../../helpers/r2Client";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";
import { validateUploadSize, validateUploadType } from "../../../helpers/uploadSizeValidation";
import { recordUploadedFile } from "../../../helpers/r2FileOwnership";
import { kycKindForFolder, newKycKey } from "../../../helpers/kycImage";
import { getRelayPartUrl, resolveUploadRoute } from "../../../helpers/uploadRelay";
import { checkUploadTarget, isAdminOnlyUploadFolder } from "../../../helpers/uploadFolderPolicy";
import { claimStoreFileKey } from "../../../helpers/storeFileKey";
import { STORE_FILE_FOLDER } from "../../../helpers/storePosts";

const DEFAULT_PART_SIZE = 50 * 1024 * 1024; // 50 MB
const MAX_PART_COUNT = 10000;

export async function handle(request: Request) {
  try {
    const json = superjson.parse(await request.text());
    const validatedInput = schema.parse(json);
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

    const partSize = validatedInput.partSize ?? DEFAULT_PART_SIZE;
    const numParts = Math.ceil(validatedInput.fileSize / partSize);
    if (numParts > MAX_PART_COUNT) {
      return new Response(superjson.stringify({ error: "This file needs larger upload parts." }), { status: 400 });
    }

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

    // The stored type is set here, so the part uploads cannot change it
    const uploadId = await createMultipartUpload(key, contentType);

    const parts: Array<{ partNumber: number; presignedUrl: string }> = [];
    const route = resolveUploadRoute(validatedInput.route);

    // Part numbers must be 1-indexed for S3
    for (let i = 1; i <= numParts; i++) {
      const presignedUrl =
        route === "relay" ? getRelayPartUrl(key, uploadId, i) : await getPresignedPartUrl(key, uploadId, i);
      parts.push({ partNumber: i, presignedUrl });
    }

    const publicUrl = await getObjectUrl(key);

    // Recorded so only this uploader can later delete the key
    await recordUploadedFile(key, session.kind === "user" ? session.ownerUserId : null);

    return new Response(superjson.stringify({ uploadId, key, publicUrl, partSize, parts, route } satisfies OutputType), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: "User not authenticated" }), { status: 401 });
    }
    
    console.error("Multipart initiate failed:", error);
    const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), { status: 400 });
  }
}