/**
 * Posts a plain-text message to the ops Google Chat space (the same incoming
 * webhook the revenue autopilot uses). Never throws: a failed post is logged.
 * Server-only.
 */
export async function postToGoogleChat(text: string): Promise<void> {
  const url = (process.env as Record<string, string | undefined>).GOOGLE_CHAT_AUTOPILOT_WEBHOOK_URL;
  if (!url) {
    console.warn("GOOGLE_CHAT_AUTOPILOT_WEBHOOK_URL is not set; skipped a Google Chat post");
    return;
  }
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) console.error(`Google Chat post failed with status ${response.status}`);
  } catch (error) {
    console.error("Google Chat post failed:", error);
  }
}