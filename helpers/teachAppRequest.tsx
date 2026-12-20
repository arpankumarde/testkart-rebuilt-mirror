import { createHash, createHmac } from "crypto";

/*
 * Calls from Testkart to TeachApp's server, signed with TEACHAPP_SHARED_SECRET: HMAC-SHA256, hex,
 * over "<unix seconds>.<sha256 hex of the body>". TeachApp checks it in lib/signed-call.ts. This is
 * a different signature from the calls TeachApp makes to us (helpers/teachAppSignature).
 */

const TEACHAPP_ORIGIN = "https://app.teachapp.in";

export function signTeachAppBody(secret: string, timestamp: string, body: string): string {
  const bodyHash = createHash("sha256").update(body, "utf8").digest("hex");
  return createHmac("sha256", secret).update(`${timestamp}.${bodyHash}`).digest("hex");
}

async function callTeachApp(path: string, payload: unknown, timeoutMs: number): Promise<Response> {
  const secret = process.env.TEACHAPP_SHARED_SECRET;
  if (!secret) throw new Error("TEACHAPP_SHARED_SECRET is not set");
  const body = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const response = await fetch(`${TEACHAPP_ORIGIN}${path}`, {
    method: "POST",
    body,
    headers: {
      "Content-Type": "application/json",
      "X-TeachApp-Timestamp": timestamp,
      "X-TeachApp-Signature": signTeachAppBody(secret, timestamp, body),
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`TeachApp answered ${response.status} for ${path}`);
  return response;
}

export type StorePart = "posts" | "pages" | "events" | "redirects";

/**
 * Tells TeachApp to forget what it remembers about these addresses, or about this store's content, so a
 * change shows at once. Name the parts that changed; without them all of the store's content is forgotten.
 * Never fails the caller: without it the change shows within five minutes.
 */
export async function refreshStoreAddresses(addresses: {
  handles?: string[];
  domains?: string[];
  storeId?: number;
  parts?: StorePart[];
}): Promise<void> {
  try {
    await callTeachApp("/api/internal/revalidate", addresses, 5_000);
  } catch (error) {
    console.error("Could not refresh TeachApp addresses:", error);
  }
}

/**
 * Has TeachApp look at the store's domain and record the outcome in store_domains. False when it did
 * not finish in time or could not be reached; a check that only ran long still finishes on its own.
 */
export async function runStoreDomainCheck(storeId: number): Promise<boolean> {
  try {
    await callTeachApp("/api/internal/domain-check", { storeId }, 25_000);
    return true;
  } catch (error) {
    console.error("TeachApp domain check did not finish:", error);
    return false;
  }
}
