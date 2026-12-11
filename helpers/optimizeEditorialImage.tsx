/** Preserve the editorial image size limit by compressing oversized still images before upload.
 * Do not flatten animated GIFs or manipulate other file types. */
export async function optimizeEditorialImage(file: File, maxBytes: number): Promise<File> {
  if (file.size <= maxBytes) return file;
  if (!/^(image\/(jpeg|jpg|png|webp))$/i.test(file.type) && !(file.type === "" && /\.(jpe?g|png|webp)$/i.test(file.name))) {
    throw new Error(`Image exceeds ${(maxBytes / 1024 / 1024).toFixed(1)} MB. Resize or compress it and try again.`);
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context || !image.naturalWidth || !image.naturalHeight) throw new Error("This image could not be resized.");
    let scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    for (let pass = 0; pass < 6; pass++) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.86, 0.72, 0.58]) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", quality));
        if (blob && blob.size <= maxBytes && (blob.type === "image/webp" || blob.type === "image/png")) {
          const extension = blob.type === "image/webp" ? "webp" : "png";
          return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.${extension}`, { type: blob.type });
        }
      }
      scale *= 0.78;
    }
    throw new Error("Could not compress this image to the upload limit. Please resize it and try again.");
  } finally {
    URL.revokeObjectURL(url);
  }
}