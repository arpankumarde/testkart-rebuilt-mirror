import { readVisitorContext, type VisitorTouch } from "./readVisitorContext";

/**
 * The app's Google sign-in starts with a call from the app (auth/oauth_authorize)
 * but ends in the phone's browser (auth/oauth_callback), which knows nothing of
 * the app's install id, traffic source or device. These two functions carry them
 * across at the end of the stored app link, so helpers/recordSignIn sees them.
 *
 * Self-reported and for analytics only: readVisitorContext and orderClientInfo
 * check every value again when they read it. Best effort, so a sign-in never
 * fails because of it.
 */

// oauth_states.redirect_to_path is varchar(500), and a longer value would stop the sign-in.
const MAX_PATH_LENGTH = 500;
const CONTEXT_PARAM = /[?&]app_ctx=([A-Za-z0-9_-]+)$/;

const DEVICE_HEADERS = {
  d: "x-client-device",
  o: "x-client-os",
  n: "x-client-os-version",
  b: "x-client-brand",
  m: "x-client-model",
  a: "x-app-version",
} as const;

type StoredTouch = { s?: string; m?: string; c?: string; r?: string; t: number };
type StoredContext = {
  p: string;
  v?: string;
  /** The last touch (l) or, without one, the first (f): the one a sign-up is credited to. */
  l?: StoredTouch;
  f?: StoredTouch;
  h?: Partial<Record<keyof typeof DEVICE_HEADERS, string>>;
};

const storeTouch = (touch: VisitorTouch): StoredTouch => ({
  s: touch.utmSource ?? undefined,
  m: touch.utmMedium ?? undefined,
  c: touch.utmCampaign ?? undefined,
  r: touch.referrerHost ?? undefined,
  t: Math.floor(touch.at.getTime() / 1000),
});

/** The app link with the app's sign-in context on the end, or unchanged when the app sent none. */
export function addAppSignInContext(appLink: string, request: Request): string {
  try {
    const { platform, visitorId, firstTouch, lastTouch } = readVisitorContext(request);
    if (platform === "web" || appLink.includes("#")) return appLink;

    const identity: StoredContext = { p: platform, v: visitorId ?? undefined };
    const source: StoredContext = lastTouch
      ? { ...identity, l: storeTouch(lastTouch) }
      : firstTouch
        ? { ...identity, f: storeTouch(firstTouch) }
        : identity;
    const device: StoredContext["h"] = {};
    for (const [key, header] of Object.entries(DEVICE_HEADERS) as [keyof typeof DEVICE_HEADERS, string][]) {
      const value = request.headers.get(header)?.trim();
      if (value) device[key] = value.slice(0, 60);
    }

    // The most useful parts that fit: the device goes first, then the source.
    const separator = appLink.includes("?") ? "&" : "?";
    for (const context of [{ ...source, h: device }, source, identity]) {
      const encoded = Buffer.from(JSON.stringify(context), "utf8").toString("base64url");
      const link = `${appLink}${separator}app_ctx=${encoded}`;
      if (link.length <= MAX_PATH_LENGTH) return link;
    }
  } catch (error) {
    console.error("Could not keep the app's sign-in context:", error);
  }
  return appLink;
}

/**
 * Splits a stored redirect into the link to send the student back to and a
 * stand-in for the app's own request, null when no context was stored.
 */
export function takeAppSignInContext(
  stored: string | null,
  requestUrl: string
): { redirectPath: string | null; appRequest: Request | null } {
  const match = stored?.match(CONTEXT_PARAM);
  if (!stored || !match) return { redirectPath: stored, appRequest: null };
  const redirectPath = stored.slice(0, match.index);
  try {
    const context = JSON.parse(Buffer.from(match[1], "base64url").toString("utf8")) as StoredContext;
    const headers = new Headers({ "x-client-platform": String(context.p) });
    if (context.v) headers.set("x-client-install-id", String(context.v));
    if (context.l || context.f) {
      headers.set("cookie", `tk_touch=${encodeURIComponent(JSON.stringify({ l: context.l, f: context.f }))}`);
    }
    for (const [key, header] of Object.entries(DEVICE_HEADERS) as [keyof typeof DEVICE_HEADERS, string][]) {
      const value = context.h?.[key];
      if (value) headers.set(header, String(value));
    }
    return { redirectPath, appRequest: new Request(requestUrl, { headers }) };
  } catch (error) {
    console.error("Could not read the app's sign-in context:", error);
    return { redirectPath, appRequest: null };
  }
}
