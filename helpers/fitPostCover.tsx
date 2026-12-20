import { optimizeEditorialImage } from "./optimizeEditorialImage";
import { POST_COVER_HEIGHT, POST_COVER_WIDTH, STORE_POST_IMAGE_MAX_MB } from "./storePosts";

/** A cropped thumbnail at the size the website shows, never enlarged, ready to upload. */
export async function fitPostCover(cropped: Blob, name: string): Promise<{ file: File; width: number }> {
  const url = URL.createObjectURL(cropped);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, POST_COVER_WIDTH / image.naturalWidth, POST_COVER_HEIGHT / image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This image could not be resized.");
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
    if (!blob) throw new Error("This image could not be resized.");
    // Browsers that cannot write WebP answer with a PNG.
    const extension = blob.type === "image/webp" ? "webp" : "png";
    const file = new File([blob], `${name.replace(/\.[^.]+$/, "")}.${extension}`, { type: blob.type });
    return { file: await optimizeEditorialImage(file, STORE_POST_IMAGE_MAX_MB * 1024 * 1024), width: canvas.width };
  } finally {
    URL.revokeObjectURL(url);
  }
}