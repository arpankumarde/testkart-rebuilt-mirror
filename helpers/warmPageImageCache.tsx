import { getPublicUrl } from "./r2Client";

/** Background task queued by readStoredPageImage: reads a page image through the CDN so its edge cache holds it. */
export async function warmPageImageCache(payload: { imageKey: string }): Promise<void> {
  try {
    const response = await fetch(getPublicUrl(payload.imageKey), { signal: AbortSignal.timeout(15_000) });
    await response.arrayBuffer();
  } catch (error) {
    console.warn(`Page image CDN warm-up failed for ${payload.imageKey}`, error);
  }
}
